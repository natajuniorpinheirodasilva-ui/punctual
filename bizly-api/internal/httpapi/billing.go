package httpapi

import (
	"context"
	"errors"
	"net/http"
	"sync"
	"time"

	"crypto/sha256"

	"github.com/jackc/pgx/v5"

	"bizly-api/internal/asaas"
)

// Plan payments through Asaas. Rules:
//   - Asaas is the source of truth. Webhooks, the owner's screen and a periodic job all end in syncBilling, which
//     reads the subscription's payments and works the state out again (billingstate.go). A webhook's content never
//     changes anything by itself, so repeated, late, out of order or lost events are harmless.
//   - A plan is only given when a payment of it is paid. Until then the company keeps what it has.
//   - Bigger plan inside a paid period: a one-off payment of the difference for the days left; once paid the plan
//     changes at once. Not paid = nothing changes. Smaller plan: waits for the end of the period already paid.
//   - One subscription is one plan (the rules in billingstate.go count on it), so every change makes a new one, due
//     when the paid period ends, and removes the old one. The card saved in the old one goes on paying the new one.
//   - CPF/CNPJ and card data are never stored here nor logged.

const (
	billingProvider  = "asaas"
	billingCurrency  = "BRL"
	billingSyncEvery = 6 * time.Hour
	// several calls to Asaas, finished even if the browser gives up (a half-made subscription is worse)
	billingTimeout = 50 * time.Second
)

type billing struct {
	client       *asaas.Client
	webhookToken [32]byte // sha256
	locks        sync.Map // company id → *sync.Mutex: one billing change at a time (the API runs as one process)
	changes      *rateLimiter
	refreshes    *rateLimiter
}

// EnableBilling turns plan payments on. Without it the plan screen says payments come soon.
func (s *Server) EnableBilling(client *asaas.Client, webhookToken string) {
	s.billing = &billing{
		client: client, webhookToken: sha256.Sum256([]byte(webhookToken)),
		changes:   newRateLimiter(20, time.Hour),
		refreshes: newRateLimiter(80, 10*time.Minute), // the screen asks by itself while waiting for a payment,
	}
}

func (b *billing) lock(companyID string) (unlock func()) {
	m, _ := b.locks.LoadOrStore(companyID, &sync.Mutex{})
	mu := m.(*sync.Mutex)
	mu.Lock()
	return mu.Unlock
}

func (s *Server) loadBilling(ctx context.Context, companyID string) (billingRow, error) {
	var b billingRow
	var upID, upPlan, upURL *string
	var upDue *time.Time
	var upCents *int64
	err := s.db.QueryRow(ctx, `
		SELECT plan_id, status::text, trial_ends_at, current_period_end, provider_customer_id,
		       provider_subscription_id, billing_plan_id, billing_canceled_at,
		       open_invoice_url, open_invoice_due, open_invoice_cents,
		       upgrade_payment_id, upgrade_plan_id, upgrade_invoice_url, upgrade_due, upgrade_cents
		FROM subscriptions WHERE company_id = $1`, companyID).
		Scan(&b.PlanID, &b.Status, &b.TrialEndsAt, &b.PeriodEnd, &b.CustomerID,
			&b.SubscriptionID, &b.BillingPlanID, &b.CanceledAt, &b.InvoiceURL, &b.InvoiceDue, &b.InvoiceCents,
			&upID, &upPlan, &upURL, &upDue, &upCents)
	if errors.Is(err, pgx.ErrNoRows) {
		return b, errNoSubscription
	}
	if err == nil && upID != nil && upPlan != nil && upURL != nil && upDue != nil && upCents != nil {
		b.Upgrade = &billingUpgrade{PaymentID: *upID, PlanID: *upPlan, InvoiceURL: *upURL, Due: *upDue, Cents: *upCents}
	}
	return b, err
}

// syncBilling reads the payments from Asaas and saves the result. The caller holds the company's lock.
func (s *Server) syncBilling(ctx context.Context, companyID string) (billingRow, error) {
	row, err := s.loadBilling(ctx, companyID)
	if err == nil && row.Upgrade != nil {
		row, err = s.syncUpgrade(ctx, companyID, row)
	}
	if err != nil || row.SubscriptionID == nil {
		return row, err
	}
	payments, err := s.billing.client.Payments(ctx, *row.SubscriptionID)
	if err != nil {
		return row, err
	}
	now := time.Now()
	state := readPayments(payments, now)
	if !state.paid && !state.refunded && row.CustomerID != nil && row.paidTime(now) && (row.running() || row.Status == "CANCELED") {
		// changed plans inside a paid period: what paid for it isn't in this subscription
		others, err := s.billing.client.CustomerPayments(ctx, *row.CustomerID)
		if err != nil {
			return row, err
		}
		all, some := changedPlanRefunds(others, *row.SubscriptionID, now)
		state.refunded = all
		if some {
			s.logger.Warn("billing: part of the period was refunded, plan kept: check /admin", "company", companyID)
		}
	}
	next, endIt := nextBilling(row, state, now)
	if endIt {
		if err := s.billing.client.DeleteSubscription(ctx, *row.SubscriptionID); err != nil {
			return row, err
		}
	}
	var due *string
	if next.InvoiceDue != nil {
		d := next.InvoiceDue.Format(dateLayout)
		due = &d
	}
	_, err = s.db.Exec(ctx, `
		UPDATE subscriptions SET plan_id = $3, status = $4, current_period_end = $5, billing_canceled_at = $6,
		       open_invoice_url = $7, open_invoice_due = $8::text::date, open_invoice_cents = $9
		WHERE company_id = $1 AND provider_subscription_id = $2`,
		companyID, *row.SubscriptionID, next.PlanID, next.Status, next.PeriodEnd, next.CanceledAt,
		next.InvoiceURL, due, next.InvoiceCents)
	if err != nil {
		return row, err
	}
	if next.Status != row.Status || next.PlanID != row.PlanID {
		s.logger.Info("billing: subscription changed", "company", companyID,
			"plan", next.PlanID, "from", row.Status, "to", next.Status)
	}
	if endIt && next.Upgrade != nil {
		// the plan it would move up from is over; if this fails, the periodic sync drops it
		dropped, err := s.dropUpgrade(ctx, companyID, next)
		if err != nil {
			s.logger.Error("billing: drop upgrade of an ended plan", "company", companyID, "err", err)
		}
		return dropped, nil
	}
	return next, nil
}

// syncUpgrade changes the plan once the difference is paid, or drops a charge left unpaid.
func (s *Server) syncUpgrade(ctx context.Context, companyID string, row billingRow) (billingRow, error) {
	up := *row.Upgrade
	payment, err := s.billing.client.Payment(ctx, up.PaymentID)
	if err != nil {
		return row, err
	}
	now := time.Now()
	if isPaidStatus(payment.Status) && !payment.Deleted {
		// the next months come at the new price, from the end of the period already paid
		return s.startSubscription(ctx, companyID, row, up.PlanID, true)
	}
	if payment.Deleted || !row.paidTime(now) || now.After(up.Due.AddDate(0, 0, billingUpgradeDays)) {
		return s.dropUpgrade(ctx, companyID, row)
	}
	return row, nil
}

// dropUpgrade forgets the open upgrade charge. Asaas refuses to delete a charge paid this very moment: that error
// goes up and the next sync sees the payment.
func (s *Server) dropUpgrade(ctx context.Context, companyID string, row billingRow) (billingRow, error) {
	if row.Upgrade == nil {
		return row, nil
	}
	if err := s.billing.client.DeletePayment(ctx, row.Upgrade.PaymentID); err != nil {
		return row, err
	}
	if _, err := s.db.Exec(ctx, `
		UPDATE subscriptions SET upgrade_payment_id = NULL, upgrade_plan_id = NULL, upgrade_invoice_url = NULL,
		       upgrade_due = NULL, upgrade_cents = NULL
		WHERE company_id = $1`, companyID); err != nil {
		return row, err
	}
	row.Upgrade = nil
	return row, nil
}

// startSubscription makes the monthly subscription of a plan and stops the others. switchNow also gives the plan
// right away (its difference was paid); otherwise it starts with the first payment.
func (s *Server) startSubscription(ctx context.Context, companyID string, row billingRow, planID string, switchNow bool) (billingRow, error) {
	if row.CustomerID == nil {
		return row, errors.New("billing: company without Asaas customer")
	}
	var cents int64
	if err := s.db.QueryRow(ctx, "SELECT base_cents FROM plan_prices WHERE plan_id = $1 AND currency = $2", planID, billingCurrency).
		Scan(&cents); err != nil {
		return row, err
	}
	client := s.billing.client
	input := asaas.SubscriptionInput{
		Customer: *row.CustomerID, BillingType: "UNDEFINED", // the owner picks Pix, boleto or card on the payment page
		Value: centsToAmount(cents), NextDueDate: firstDue(row, time.Now()).Format(dateLayout), Cycle: "MONTHLY",
		Description: "Punctual - plano " + billingPlanName(planID), ExternalReference: companyID,
	}
	// only from a subscription still running: who canceled chooses how to pay again
	if row.running() {
		card, err := client.SavedCard(ctx, *row.SubscriptionID)
		if err != nil {
			return row, err // nothing changed yet; going on would lose the card
		}
		if card != "" {
			input.BillingType, input.CreditCardToken = "CREDIT_CARD", card
		}
	}
	subID, err := client.CreateSubscription(ctx, input)
	var refused *asaas.Error
	if input.CreditCardToken != "" && errors.As(err, &refused) && refused.Status == http.StatusBadRequest {
		// card expired or blocked: the plan changes anyway, with an invoice to pay
		s.logger.Warn("billing: saved card refused", "company", companyID, "err", err)
		input.BillingType, input.CreditCardToken = "UNDEFINED", ""
		subID, err = client.CreateSubscription(ctx, input)
	}
	if err != nil {
		return row, err
	}
	// canceled with paid days left and back again: active, the charges go on from the end of that period
	if _, err := s.db.Exec(ctx, `
		UPDATE subscriptions SET provider = $2, provider_subscription_id = $3, billing_plan_id = $4, billing_canceled_at = NULL,
		       plan_id = CASE WHEN $5 THEN $4 ELSE plan_id END,
		       status = CASE WHEN status = 'CANCELED' AND current_period_end > now() THEN 'ACTIVE'::subscription_status ELSE status END,
		       open_invoice_url = NULL, open_invoice_due = NULL, open_invoice_cents = NULL,
		       upgrade_payment_id = NULL, upgrade_plan_id = NULL, upgrade_invoice_url = NULL, upgrade_due = NULL, upgrade_cents = NULL
		WHERE company_id = $1`, companyID, billingProvider, subID, planID, switchNow); err != nil {
		// not saved: nobody would recognise its payments
		if derr := client.DeleteSubscription(ctx, subID); derr != nil {
			s.logger.Error("billing: subscription left behind in Asaas", "company", companyID, "subscription", subID, "err", derr)
		}
		return row, err
	}
	s.logger.Info("billing: subscription created", "company", companyID, "plan", planID, "upgrade", switchNow)

	// from here the subscription exists: what fails is fixed by the next sync
	if err := s.removeOtherSubscriptions(ctx, companyID, subID); err != nil {
		s.logger.Error("billing: remove old subscription", "company", companyID, "err", err)
	}
	return s.loadBilling(ctx, companyID)
}

// removeOtherSubscriptions ends every live Asaas subscription of the company except the one in use: the old one
// after a plan change, or one left by a request cut in the middle.
func (s *Server) removeOtherSubscriptions(ctx context.Context, companyID, keep string) error {
	subs, err := s.billing.client.SubscriptionsOf(ctx, companyID)
	if err != nil {
		return err
	}
	for _, sub := range subs {
		if sub.ID == keep {
			continue
		}
		if err := s.billing.client.DeleteSubscription(ctx, sub.ID); err != nil {
			return err
		}
	}
	return nil
}

// StartBillingSync checks every running subscription now and then: it catches lost webhooks, marks late payments
// and ends abandoned subscriptions.
func (s *Server) StartBillingSync(ctx context.Context) {
	if s.billing == nil {
		return
	}
	go func() {
		timer := time.NewTimer(2 * time.Minute)
		defer timer.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-timer.C:
				s.syncAllBilling(ctx)
				timer.Reset(billingSyncEvery)
			}
		}
	}()
}

func (s *Server) syncAllBilling(ctx context.Context) {
	rows, err := s.db.Query(ctx, `SELECT company_id FROM subscriptions
		WHERE provider = $1 AND (upgrade_payment_id IS NOT NULL
		      OR provider_subscription_id IS NOT NULL AND billing_canceled_at IS NULL)`, billingProvider)
	if err != nil {
		s.logger.Error("billing: list to sync", "err", err)
		return
	}
	ids, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		s.logger.Error("billing: list to sync", "err", err)
		return
	}
	for _, id := range ids {
		if err := s.syncCompanyBilling(ctx, id, true); err != nil {
			s.logger.Error("billing: sync", "company", id, "err", err)
		}
	}
}

func (s *Server) syncCompanyBilling(ctx context.Context, companyID string, removeOthers bool) error {
	defer s.billing.lock(companyID)()
	row, err := s.syncBilling(ctx, companyID)
	if err != nil || !removeOthers || !row.running() {
		return err
	}
	return s.removeOtherSubscriptions(ctx, companyID, *row.SubscriptionID)
}

// ---------- routes (owner only) ----------

type billingInvoice struct {
	URL    string  `json:"url"` // empty while Asaas hasn't made the page
	Due    string  `json:"due"` // YYYY-MM-DD
	Amount float64 `json:"amount"`
}

// What the plan screen shows:
//   - none:      nothing running in Asaas
//   - waiting:   chose a plan (trial or free); it starts when the invoice is paid
//   - upgrade:   a bigger plan waits for the payment of the difference; the current one goes on
//   - scheduled: a smaller plan starts when the paid period ends
//   - running:   paid, renewing every month
//   - late:      the month ended and the invoice isn't paid
//   - canceled:  no more charges; the plan goes on until the paid period ends
type billingResponse struct {
	Enabled     bool               `json:"enabled"`
	HasCustomer bool               `json:"has_customer"` // CPF/CNPJ already given
	State       string             `json:"state"`
	PlanID      string             `json:"plan_id"` // the plan State talks about
	Until       *time.Time         `json:"until"`   // end of the paid period
	Invoice     *billingInvoice    `json:"invoice"`
	Upgrades    map[string]float64 `json:"upgrades"` // plan → price to move to it now; plans not listed have no extra charge
}

func billingAnswer(row billingRow, prices map[string]int64, now time.Time) billingResponse {
	out := billingResponse{Enabled: true, HasCustomer: row.CustomerID != nil, State: "none", Upgrades: map[string]float64{}}
	for id, price := range prices {
		if cents := upgradeCents(row, prices[row.PlanID], price, now); cents > 0 {
			out.Upgrades[id] = centsToAmount(cents)
		}
	}
	paid := row.paidTime(now)
	if paid {
		out.Until = row.PeriodEnd
	}
	if up := row.Upgrade; up != nil {
		out.State, out.PlanID = "upgrade", up.PlanID
		out.Invoice = &billingInvoice{URL: up.InvoiceURL, Due: up.Due.Format(dateLayout), Amount: centsToAmount(up.Cents)}
		return out
	}
	if !row.running() {
		if row.Status == "CANCELED" && paid {
			out.State, out.PlanID = "canceled", row.PlanID
		}
		return out
	}
	if row.BillingPlanID != nil {
		out.PlanID = *row.BillingPlanID
	}
	switch {
	case row.Status == "PAST_DUE":
		out.State = "late"
	case paid && out.PlanID == row.PlanID:
		out.State = "running"
	case paid:
		out.State = "scheduled"
	default:
		out.State = "waiting"
	}
	if row.InvoiceDue != nil && row.InvoiceCents != nil {
		out.Invoice = &billingInvoice{Due: row.InvoiceDue.Format(dateLayout), Amount: centsToAmount(*row.InvoiceCents)}
		if row.InvoiceURL != nil {
			out.Invoice.URL = *row.InvoiceURL
		}
	}
	return out
}

func (s *Server) writeBilling(w http.ResponseWriter, r *http.Request, row billingRow) {
	prices := map[string]int64{}
	rows, err := s.db.Query(r.Context(), `SELECT pp.plan_id, pp.base_cents FROM plan_prices pp
		JOIN plans p ON p.id = pp.plan_id WHERE p.is_active AND pp.currency = $1`, billingCurrency)
	if err == nil {
		var id string
		var cents int64
		_, err = pgx.ForEachRow(rows, []any{&id, &cents}, func() error { prices[id] = cents; return nil })
	}
	if err != nil {
		s.logger.Error("billing: prices", "err", err)
		writeError(w, http.StatusInternalServerError, errInternal)
		return
	}
	writeJSON(w, http.StatusOK, billingAnswer(row, prices, time.Now()))
}

// requireBilling: owner only, and payments on. Works on a lapsed account: paying is how it comes back.
func (s *Server) requireBilling(next http.HandlerFunc) http.HandlerFunc {
	return s.requireAuth(func(w http.ResponseWriter, r *http.Request) {
		if claimsFrom(r).Role != "OWNER" {
			writeError(w, http.StatusForbidden, errBillingOwnerOnly)
			return
		}
		if s.billing == nil {
			writeError(w, http.StatusServiceUnavailable, errBillingOff)
			return
		}
		next(w, r)
	})
}

func (s *Server) writeBillingError(w http.ResponseWriter, action, companyID string, err error) {
	if writeHTTPError(w, err) {
		return
	}
	if errors.Is(err, errNoSubscription) {
		writeError(w, http.StatusNotFound, errSubscriptionNotFound)
		return
	}
	s.logger.Error("billing: "+action, "company", companyID, "err", err)
	var refused *asaas.Error
	if errors.As(err, &refused) && refused.Status == http.StatusBadRequest {
		writeError(w, http.StatusBadGateway, errBillingRefused)
		return
	}
	writeError(w, http.StatusBadGateway, errBillingUnavailable)
}

// handleGetBilling: GET /billing, from our own data.
func (s *Server) handleGetBilling(w http.ResponseWriter, r *http.Request) {
	claims := claimsFrom(r)
	if claims.Role != "OWNER" {
		writeError(w, http.StatusForbidden, errBillingOwnerOnly)
		return
	}
	if s.billing == nil {
		writeJSON(w, http.StatusOK, billingResponse{State: "none"})
		return
	}
	row, err := s.loadBilling(r.Context(), claims.CompanyID)
	if err != nil {
		s.writeBillingError(w, "load", claims.CompanyID, err)
		return
	}
	s.writeBilling(w, r, row)
}

// handleRefreshBilling: POST /billing/refresh asks Asaas now (the owner came back from the payment page).
func (s *Server) handleRefreshBilling(w http.ResponseWriter, r *http.Request) {
	companyID := claimsFrom(r).CompanyID
	if !s.billing.refreshes.allow(companyID) {
		writeError(w, http.StatusTooManyRequests, errTooManyAttempts)
		return
	}
	ctx, cancel := context.WithTimeout(context.WithoutCancel(r.Context()), billingTimeout)
	defer cancel()
	defer s.billing.lock(companyID)()
	row, err := s.syncBilling(ctx, companyID)
	if err != nil {
		s.writeBillingError(w, "refresh", companyID, err)
		return
	}
	s.writeBilling(w, r, row)
}

type billingInput struct {
	PlanID  string `json:"plan_id"`
	CpfCnpj string `json:"cpf_cnpj"` // needed the first time
}

// handleSubscribe: POST /billing/subscribe starts a paid plan or changes it. The answer has the invoice to pay.
func (s *Server) handleSubscribe(w http.ResponseWriter, r *http.Request) {
	claims := claimsFrom(r)
	var in billingInput
	if err := decodeJSON(w, r, &in); err != nil {
		writeError(w, http.StatusBadRequest, errInvalidBody)
		return
	}
	document := cleanDocument(in.CpfCnpj)
	if in.CpfCnpj != "" && !validDocument(document) {
		writeError(w, http.StatusBadRequest, errBillingDocument)
		return
	}
	if !s.billing.changes.allow(claims.CompanyID) {
		writeError(w, http.StatusTooManyRequests, errTooManyAttempts)
		return
	}
	ctx, cancel := context.WithTimeout(context.WithoutCancel(r.Context()), billingTimeout)
	defer cancel()
	defer s.billing.lock(claims.CompanyID)()

	row, err := s.subscribe(ctx, claims.CompanyID, claims.Subject, in.PlanID, document)
	if err != nil {
		s.writeBillingError(w, "subscribe", claims.CompanyID, err)
		return
	}
	s.writeBilling(w, r, row)
}

func (s *Server) subscribe(ctx context.Context, companyID, userID, planID, document string) (billingRow, error) {
	// what was just paid counts before deciding anything
	row, err := s.syncBilling(ctx, companyID)
	if err != nil {
		return row, err
	}
	if row.Upgrade != nil {
		if row.Upgrade.PlanID == planID {
			return row, nil // double click: the same charge
		}
		if row, err = s.dropUpgrade(ctx, companyID, row); err != nil {
			return row, err
		}
	}
	if row.running() && row.BillingPlanID != nil && *row.BillingPlanID == planID {
		return row, nil // double click, or the same plan again
	}

	var companyName, currency, userName, email string
	var currentCents int64
	var maxStaff *int
	var cents int64
	var staff int
	err = s.db.QueryRow(ctx, `
		SELECT p.max_staff, pp.base_cents, c.name, c.currency, u.name, u.email,
		       (SELECT count(*) FROM memberships m WHERE m.company_id = c.id AND m.removed_at IS NULL),
		       COALESCE((SELECT base_cents FROM plan_prices WHERE plan_id = $5 AND currency = $4), 0)
		FROM plans p
		JOIN plan_prices pp ON pp.plan_id = p.id AND pp.currency = $4
		JOIN companies c ON c.id = $2
		JOIN users u ON u.id = $3
		WHERE p.id = $1 AND p.is_active AND pp.base_cents > 0`, planID, companyID, userID, billingCurrency, row.PlanID).
		Scan(&maxStaff, &cents, &companyName, &currency, &userName, &email, &staff, &currentCents)
	if errors.Is(err, pgx.ErrNoRows) {
		return row, newHTTPError(http.StatusBadRequest, errBillingPlan)
	}
	if err != nil {
		return row, err
	}
	if currency != billingCurrency {
		return row, newHTTPError(http.StatusConflict, errBillingCurrency)
	}
	if teamOverLimit(maxStaff, staff) {
		return row, newHTTPError(http.StatusConflict, errBillingTeamTooBig)
	}
	if row.CustomerID == nil && document == "" {
		return row, newHTTPError(http.StatusBadRequest, errBillingDocument)
	}

	client := s.billing.client
	if document != "" {
		customer := asaas.CustomerInput{Name: userName, CpfCnpj: document, Email: email, ExternalReference: companyID}
		if len(document) == 14 {
			customer.Name = companyName
		}
		if row.CustomerID != nil {
			if err := client.UpdateCustomer(ctx, *row.CustomerID, customer); err != nil {
				return row, err
			}
		} else {
			id, err := client.CreateCustomer(ctx, customer)
			if err != nil {
				return row, err
			}
			if _, err := s.db.Exec(ctx, "UPDATE subscriptions SET provider = $2, provider_customer_id = $3 WHERE company_id = $1",
				companyID, billingProvider, id); err != nil {
				return row, err
			}
			row.CustomerID = &id
		}
	}

	now := time.Now()
	if charge := upgradeCents(row, currentCents, cents, now); charge > 0 {
		return s.startUpgrade(ctx, companyID, row, planID, charge, now)
	}
	if row, err = s.startSubscription(ctx, companyID, row, planID, false); err != nil {
		return row, err
	}
	synced, err := s.syncBilling(ctx, companyID)
	if err != nil {
		s.logger.Error("billing: sync after subscribing", "company", companyID, "err", err)
		return row, nil
	}
	return synced, nil
}

// startUpgrade charges the difference; the running subscription isn't touched until it is paid (syncUpgrade).
func (s *Server) startUpgrade(ctx context.Context, companyID string, row billingRow, planID string, cents int64, now time.Time) (billingRow, error) {
	client := s.billing.client
	payment, err := client.CreatePayment(ctx, asaas.PaymentInput{
		Customer: *row.CustomerID, BillingType: "UNDEFINED", Value: centsToAmount(cents),
		DueDate:     billingDay(now).AddDate(0, 0, 1).Format(dateLayout),
		Description: "Punctual - mudança para o plano " + billingPlanName(planID), ExternalReference: companyID,
	})
	if err != nil {
		return row, err
	}
	if _, err := s.db.Exec(ctx, `
		UPDATE subscriptions SET upgrade_payment_id = $2, upgrade_plan_id = $3, upgrade_invoice_url = $4,
		       upgrade_due = $5::text::date, upgrade_cents = $6
		WHERE company_id = $1`, companyID, payment.ID, planID, safeInvoiceURL(payment.InvoiceURL),
		billingDay(now).AddDate(0, 0, 1).Format(dateLayout), cents); err != nil {
		if derr := client.DeletePayment(ctx, payment.ID); derr != nil {
			s.logger.Error("billing: upgrade charge left behind in Asaas", "company", companyID, "payment", payment.ID, "err", derr)
		}
		return row, err
	}
	s.logger.Info("billing: upgrade charge created", "company", companyID, "plan", planID)
	return s.loadBilling(ctx, companyID)
}

// handleDropUpgrade: DELETE /billing/upgrade gives up a bigger plan not paid yet; the current one goes on.
func (s *Server) handleDropUpgrade(w http.ResponseWriter, r *http.Request) {
	companyID := claimsFrom(r).CompanyID
	ctx, cancel := context.WithTimeout(context.WithoutCancel(r.Context()), billingTimeout)
	defer cancel()
	defer s.billing.lock(companyID)()

	row, err := s.syncBilling(ctx, companyID) // paid meanwhile: the plan changes and there is nothing to drop
	if err == nil {
		row, err = s.dropUpgrade(ctx, companyID, row)
	}
	if err != nil {
		s.writeBillingError(w, "drop upgrade", companyID, err)
		return
	}
	s.writeBilling(w, r, row)
}

// handleCancelBilling: POST /billing/cancel stops the charges. A paid plan stays until the period ends.
func (s *Server) handleCancelBilling(w http.ResponseWriter, r *http.Request) {
	companyID := claimsFrom(r).CompanyID
	ctx, cancel := context.WithTimeout(context.WithoutCancel(r.Context()), billingTimeout)
	defer cancel()
	defer s.billing.lock(companyID)()

	row, err := s.cancelBilling(ctx, companyID)
	if err != nil {
		s.writeBillingError(w, "cancel", companyID, err)
		return
	}
	s.writeBilling(w, r, row)
}

func (s *Server) cancelBilling(ctx context.Context, companyID string) (billingRow, error) {
	row, err := s.syncBilling(ctx, companyID)
	if err == nil {
		row, err = s.dropUpgrade(ctx, companyID, row)
	}
	if err != nil || !row.running() {
		return row, err
	}
	// every live one, also a leftover of a plan change
	if err := s.removeOtherSubscriptions(ctx, companyID, *row.SubscriptionID); err != nil {
		return row, err
	}
	if err := s.billing.client.DeleteSubscription(ctx, *row.SubscriptionID); err != nil {
		return row, err
	}
	_, err = s.db.Exec(ctx, `
		UPDATE subscriptions SET billing_canceled_at = now(),
		       status = CASE WHEN status IN ('ACTIVE', 'PAST_DUE') AND current_period_end IS NOT NULL
		                     THEN 'CANCELED'::subscription_status ELSE status END,
		       open_invoice_url = NULL, open_invoice_due = NULL, open_invoice_cents = NULL
		WHERE company_id = $1`, companyID)
	if err != nil {
		return row, err
	}
	s.logger.Info("billing: subscription canceled by the owner", "company", companyID)
	return s.loadBilling(ctx, companyID)
}
