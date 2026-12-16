package httpapi

import (
	"math"
	"net/url"
	"strings"
	"time"

	"bizly-api/internal/asaas"
)

// Billing rules without I/O: from the list of payments in Asaas to the company's plan and status.

const (
	// first payment's due date when there is no trial or paid period left
	billingFirstDueDays = 2
	// an invoice unpaid for this long ends the subscription, so bills don't pile up
	billingStaleDays = pastDueGraceDays
	// an upgrade charge not paid by then is dropped (its price depends on the days left)
	billingUpgradeDays = 4
	// Asaas refuses charges under R$ 5
	billingMinCents = 500
)

// Asaas dates have no time: they are days in Brazil
var billingLocation = func() *time.Location {
	if loc, err := time.LoadLocation("America/Sao_Paulo"); err == nil {
		return loc
	}
	return time.FixedZone("BRT", -3*60*60)
}()

// billingRow is the billing part of a subscriptions row.
type billingRow struct {
	PlanID         string
	Status         string
	TrialEndsAt    *time.Time
	PeriodEnd      *time.Time
	CustomerID     *string
	SubscriptionID *string
	BillingPlanID  *string // the plan being charged; becomes PlanID once paid
	CanceledAt     *time.Time
	InvoiceURL     *string
	InvoiceDue     *time.Time
	InvoiceCents   *int64
	Upgrade        *billingUpgrade
}

// billingUpgrade is the open charge for moving to a bigger plan now.
type billingUpgrade struct {
	PaymentID  string
	PlanID     string
	InvoiceURL string
	Due        time.Time
	Cents      int64
}

// paidTime: the company is inside a period it paid for
func (b billingRow) paidTime(now time.Time) bool {
	return (b.Status == "ACTIVE" || b.Status == "CANCELED") && b.PeriodEnd != nil && b.PeriodEnd.After(now)
}

// upgradeCents is what moving to a bigger plan costs now: the price difference for the days left of the period
// already paid. 0 = there is nothing to prorate (no paid time, or not a bigger plan).
func upgradeCents(row billingRow, currentPrice, newPrice int64, now time.Time) int64 {
	if !row.paidTime(now) || newPrice <= currentPrice {
		return 0
	}
	from := billingDay(now)
	if row.TrialEndsAt != nil && billingDay(*row.TrialEndsAt).After(from) {
		from = billingDay(*row.TrialEndsAt) // subscribed during the trial: its free days aren't charged
	}
	days := int64(math.Round(billingDay(*row.PeriodEnd).Sub(from).Hours() / 24))
	if days < 1 {
		return 0
	}
	return max((newPrice-currentPrice)*days/30, billingMinCents)
}

// billingPlanName is the plan's name on the invoice, which is always in Portuguese.
func billingPlanName(planID string) string {
	switch planID {
	case "DUO":
		return "Dupla"
	case "TEAM":
		return "Equipe"
	case "TEAM_PLUS":
		return "Equipe Plus"
	case "BUSINESS":
		return "Negócio"
	}
	return "Solo"
}

func isPaidStatus(status string) bool {
	switch status {
	case "RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH", "DUNNING_RECEIVED":
		return true
	}
	return false
}

// isReturnedStatus: the money went back (refund or chargeback)
func isReturnedStatus(status string) bool {
	switch status {
	case "REFUNDED", "REFUND_REQUESTED", "REFUND_IN_PROGRESS",
		"CHARGEBACK_REQUESTED", "CHARGEBACK_DISPUTE", "AWAITING_CHARGEBACK_REVERSAL":
		return true
	}
	return false
}

// running: there is a subscription in Asaas that keeps charging
func (b billingRow) running() bool { return b.SubscriptionID != nil && b.CanceledAt == nil }

type openInvoice struct {
	url   string
	due   time.Time
	cents int64
}

type billingState struct {
	paid      bool
	starts    time.Time // first paid day, only when paid
	periodEnd time.Time // only when paid
	refunded  bool      // money went back (refund or chargeback)
	stale     bool      // an invoice has been overdue for too long
	open      *openInvoice
}

func parseBillingDate(s string) (time.Time, bool) {
	t, err := time.ParseInLocation(dateLayout, s, billingLocation)
	return t, err == nil
}

// addMonth keeps the day, or uses the month's last one (Jan 31 → Feb 28).
func addMonth(d time.Time) time.Time {
	first := time.Date(d.Year(), d.Month()+1, 1, 0, 0, 0, 0, d.Location())
	last := first.AddDate(0, 1, -1).Day()
	return first.AddDate(0, 0, min(d.Day(), last)-1)
}

func endOfDay(d time.Time) time.Time {
	return time.Date(d.Year(), d.Month(), d.Day(), 23, 59, 59, 0, d.Location())
}

// billingDay is midnight, in Brazil, of the day t falls on.
func billingDay(t time.Time) time.Time {
	t = t.In(billingLocation)
	return time.Date(t.Year(), t.Month(), t.Day(), 0, 0, 0, 0, billingLocation)
}

// readPayments works out the state of one subscription. A payment covers the month that starts on its original
// due date (dueDate can be moved when asking for a new copy of the bill; the cycle doesn't move).
func readPayments(payments []asaas.Payment, now time.Time) billingState {
	type invoice struct {
		cycle, due time.Time
		p          asaas.Payment
	}
	var st billingState
	var paid, open []invoice
	for _, p := range payments {
		due, ok := parseBillingDate(p.DueDate)
		if !ok {
			continue
		}
		cycle, ok := parseBillingDate(p.OriginalDueDate)
		if !ok {
			cycle = due
		}
		if isPaidStatus(p.Status) {
			paid = append(paid, invoice{cycle, due, p})
			continue
		}
		switch {
		case p.Status == "PENDING" || p.Status == "OVERDUE":
			open = append(open, invoice{cycle, due, p})
		case isReturnedStatus(p.Status):
			st.refunded = true
		}
	}

	if len(paid) > 0 {
		last := paid[0]
		st.starts = paid[0].cycle
		for _, i := range paid[1:] {
			if i.cycle.Before(st.starts) {
				st.starts = i.cycle
			}
			if i.cycle.After(last.cycle) {
				last = i
			}
		}
		end := addMonth(last.cycle)
		// the next invoice has the exact date (the 31st comes back after a short month)
		for _, i := range open {
			if i.cycle.After(last.cycle) && i.cycle.Before(last.cycle.AddDate(0, 0, 32)) {
				end = i.cycle
			}
		}
		// first payment made late: the plan wasn't on before it, so the month counts from the payment
		if len(paid) == 1 {
			if d, ok := paidDay(last.p); ok {
				if late := addMonth(d); d.After(last.cycle) && late.After(end) {
					end = late
				}
			}
		}
		st.paid, st.periodEnd = true, endOfDay(end)
	}

	limit := billingDay(now).AddDate(0, 0, -billingStaleDays)
	for _, i := range open {
		if i.due.Before(limit) {
			st.stale = true
		}
		if st.open == nil || i.due.Before(st.open.due) {
			st.open = &openInvoice{url: safeInvoiceURL(i.p.InvoiceURL), due: i.due, cents: int64(math.Round(i.p.Value * 100))}
		}
	}
	return st
}

// paidDay is the day the customer paid.
func paidDay(p asaas.Payment) (time.Time, bool) {
	for _, day := range []string{p.ClientPaymentDate, p.ConfirmedDate, p.PaymentDate} {
		if d, ok := parseBillingDate(day); ok {
			return d, true
		}
	}
	return time.Time{}, false
}

// changedPlanRefunds looks for money returned after a plan change. The period in course was then paid outside the
// subscription in use: by an invoice of the removed one and, for a bigger plan, by a one-off charge.
// all: everything paid for the period went back. some: only part of it did, which takes a person to judge.
func changedPlanRefunds(payments []asaas.Payment, subscriptionID string, now time.Time) (all, some bool) {
	returned, kept := 0, 0
	count := func(p asaas.Payment) {
		if isReturnedStatus(p.Status) {
			returned++
		} else {
			kept++
		}
	}
	day := func(p asaas.Payment) time.Time {
		if d, ok := paidDay(p); ok {
			return d
		}
		d, _ := parseBillingDate(p.DateCreated)
		return d
	}

	var start time.Time // when the period in course was paid
	for _, p := range payments {
		if p.Subscription == "" || p.Subscription == subscriptionID || p.Status == "PENDING" || p.Status == "OVERDUE" {
			continue
		}
		from, ok := parseBillingDate(p.OriginalDueDate)
		if !ok {
			from, _ = parseBillingDate(p.DueDate)
		}
		paid := day(p)
		if paid.After(from) {
			from = paid // paid late: the month counts from the payment
		}
		if endOfDay(addMonth(from)).Before(now) {
			continue // an older month
		}
		count(p)
		if start.IsZero() || paid.Before(start) {
			start = paid
		}
	}
	if returned+kept == 0 {
		return false, false // paid by hand: nothing here says otherwise
	}
	for _, p := range payments {
		// a charge for moving up only counts in the period it was paid in
		if p.Subscription == "" && p.Status != "PENDING" && p.Status != "OVERDUE" && !day(p).Before(start) {
			count(p)
		}
	}
	return returned > 0 && kept == 0, returned > 0 && kept > 0
}

// safeInvoiceURL: the owner is sent there to pay, so only Asaas pages pass.
func safeInvoiceURL(raw string) string {
	u, err := url.Parse(raw)
	if err != nil || u.Scheme != "https" || (u.Hostname() != "asaas.com" && !strings.HasSuffix(u.Hostname(), ".asaas.com")) {
		return ""
	}
	return raw
}

// nextBilling applies what the payments say to the stored row. endIt: the subscription must be removed from Asaas.
func nextBilling(row billingRow, st billingState, now time.Time) (next billingRow, endIt bool) {
	next = row
	next.InvoiceURL, next.InvoiceDue, next.InvoiceCents = nil, nil, nil
	if st.open != nil && row.CanceledAt == nil {
		next.InvoiceDue, next.InvoiceCents = &st.open.due, &st.open.cents
		if st.open.url != "" {
			next.InvoiceURL = &st.open.url
		}
	}

	switch {
	case st.paid:
		end := st.periodEnd
		next.PeriodEnd = &end
		// a smaller plan paid ahead waits for its first day: the bigger one is already paid until there
		if row.BillingPlanID != nil && !(row.paidTime(now) && now.Before(st.starts)) {
			next.PlanID = *row.BillingPlanID
		}
		switch {
		case row.CanceledAt != nil:
			next.Status = "CANCELED"
		case now.After(end):
			next.Status = "PAST_DUE"
		default:
			next.Status = "ACTIVE"
		}
	case st.refunded:
		// everything paid went back: access ends (kept as is if it had already ended)
		next.Status = "CANCELED"
		if row.PeriodEnd == nil || row.PeriodEnd.After(now) {
			next.PeriodEnd = &now
		}
	case row.Status == "ACTIVE" && row.PeriodEnd != nil && now.After(*row.PeriodEnd):
		// changed plans (or used to pay by hand) and the new invoice wasn't paid
		next.Status = "PAST_DUE"
	}

	if row.CanceledAt == nil && (st.stale || (st.refunded && !st.paid)) {
		endIt = true
		next.CanceledAt = &now
		next.InvoiceURL, next.InvoiceDue, next.InvoiceCents = nil, nil, nil
		if next.Status != "TRIALING" && next.Status != statusFree {
			next.Status = "CANCELED"
		}
	}
	return next, endIt
}

// firstDue: the trial or the period already paid is never lost by subscribing.
func firstDue(row billingRow, now time.Time) time.Time {
	due := billingDay(now).AddDate(0, 0, billingFirstDueDays)
	var until *time.Time
	switch row.Status {
	case "TRIALING":
		until = row.TrialEndsAt
	case "ACTIVE", "CANCELED":
		until = row.PeriodEnd
	}
	if until != nil {
		if day := billingDay(*until); day.After(due) {
			due = day
		}
	}
	return due
}

// ---------- CPF / CNPJ ----------

// cleanDocument drops punctuation. CNPJ may have letters since July 2026.
func cleanDocument(s string) string {
	return strings.Map(func(r rune) rune {
		if r >= '0' && r <= '9' || r >= 'A' && r <= 'Z' {
			return r
		}
		return -1
	}, strings.ToUpper(s))
}

// validDocument checks the two final digits of a CPF (11) or CNPJ (14, letters count as ASCII - 48).
func validDocument(d string) bool {
	var weights []int
	switch len(d) {
	case 11:
		weights = []int{11, 10, 9, 8, 7, 6, 5, 4, 3, 2}
	case 14:
		weights = []int{6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2}
	default:
		return false
	}
	if strings.Count(d, d[:1]) == len(d) {
		return false
	}
	for i, r := range d {
		if r > '9' && (len(d) == 11 || i >= 12) {
			return false
		}
	}
	for _, n := range []int{len(d) - 2, len(d) - 1} {
		sum := 0
		for i := range n {
			sum += int(d[i]-'0') * weights[len(weights)-n+i]
		}
		digit := 11 - sum%11
		if digit > 9 {
			digit = 0
		}
		if int(d[n]-'0') != digit {
			return false
		}
	}
	return true
}
