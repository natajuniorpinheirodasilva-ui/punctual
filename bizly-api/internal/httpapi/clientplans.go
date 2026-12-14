package httpapi

import (
	"context"
	"errors"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"bizly-api/internal/database"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

// Client plans: a recurring plan the business sells to its own clients (e.g. R$ 120/month, up to 4 haircuts;
// weekly and fortnightly too). No money goes through us: the owner marks each period as paid, which records an
// income entry.

const (
	maxClientPlanUses     = 60
	maxClientPlansListed  = 200
	maxPlanSubscribers    = 2000
	clientPlanDescription = 200 // transactions.description limit
)

// ---- plan months ----

// civil drops the clock: a date at midnight UTC, so day arithmetic ignores time zones.
func civil(t time.Time) time.Time {
	return time.Date(t.Year(), t.Month(), t.Day(), 0, 0, 0, 0, time.UTC)
}

// monthAnniversary is started moved n months ahead, on the same day of the month or the month's last day
// (a plan started on 31/01 renews on 28/02, then 31/03).
func monthAnniversary(started time.Time, n int) time.Time {
	first := time.Date(started.Year(), started.Month()+time.Month(n), 1, 0, 0, 0, 0, time.UTC)
	last := first.AddDate(0, 1, -1).Day()
	return first.AddDate(0, 0, min(started.Day(), last)-1)
}

// planMonth is the plan month holding day: [start, end), both civil dates. A plan month runs from the
// subscription's start day (started 10/03 -> 10/03 to 09/04). Days before the start fall in the first month.
func planMonth(started, day time.Time) (time.Time, time.Time) {
	started, day = civil(started), civil(day)
	n := (day.Year()-started.Year())*12 + int(day.Month()-started.Month())
	if n < 0 {
		n = 0
	}
	if n > 0 && monthAnniversary(started, n).After(day) {
		n--
	}
	return monthAnniversary(started, n), monthAnniversary(started, n+1)
}

const (
	periodWeek      = "WEEK"
	periodFortnight = "FORTNIGHT"
	periodMonth     = "MONTH"
)

// planPeriod is the plan period holding day: [start, end), civil dates counted from the subscription's start.
// Weeks and fortnights are 7 and 14 days; months follow planMonth. Days before the start fall in the first one.
func planPeriod(period string, started, day time.Time) (time.Time, time.Time) {
	days := 0
	switch period {
	case periodWeek:
		days = 7
	case periodFortnight:
		days = 14
	default:
		return planMonth(started, day)
	}
	started, day = civil(started), civil(day)
	n := int(day.Sub(started).Hours()/24) / days
	if n < 0 {
		n = 0
	}
	from := started.AddDate(0, 0, n*days)
	return from, from.AddDate(0, 0, days)
}

// periodPaid: the subscription's period holding today was marked as paid.
func periodPaid(ctx context.Context, tx pgx.Tx, subID, period string, started time.Time, loc *time.Location) (bool, error) {
	from, _ := planPeriod(period, started, civil(time.Now().In(loc)))
	var paid bool
	err := tx.QueryRow(ctx, "SELECT EXISTS (SELECT 1 FROM client_plan_payments WHERE subscription_id = $1 AND month_start = $2)",
		subID, from).Scan(&paid)
	return paid, err
}

// planUnpaid: the client has a running subscription whose current period isn't paid.
func planUnpaid(ctx context.Context, tx pgx.Tx, customerID string, loc *time.Location) (bool, error) {
	var subID, period string
	var started time.Time
	err := tx.QueryRow(ctx, `
		SELECT sub.id, p.period, sub.started_on FROM client_subscriptions sub JOIN client_plans p ON p.id = sub.plan_id
		WHERE sub.customer_id = $1 AND sub.canceled_at IS NULL AND sub.started_on <= $2`,
		customerID, civil(time.Now().In(loc))).Scan(&subID, &period, &started)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	paid, err := periodPaid(ctx, tx, subID, period, started, loc)
	return !paid, err
}

// calendarWeek is the Monday-to-Sunday week holding day: [monday, next monday).
func calendarWeek(day time.Time) (time.Time, time.Time) {
	day = civil(day)
	monday := day.AddDate(0, 0, -((int(day.Weekday()) + 6) % 7))
	return monday, monday.AddDate(0, 0, 7)
}

// inZone turns a civil date into midnight in the company's time zone (for timestamptz comparisons).
func inZone(d time.Time, loc *time.Location) time.Time {
	return time.Date(d.Year(), d.Month(), d.Day(), 0, 0, 0, 0, loc)
}

// planCover is a subscription that covers an appointment.
type planCover struct {
	SubscriptionID string
	Commission     bool // the professional earns commission on the service's normal price
	PlanName       string
	Left           *int // uses left in the period after this one; nil = unlimited
}

// commissionBase is what the commission of an appointment is computed on: nil = its price; on a plan, the
// service's normal price when the plan pays commission, else 0.
func (c *planCover) commissionBase(servicePriceCents int64) *int64 {
	if c == nil {
		return nil
	}
	var base int64
	if c.Commission {
		base = servicePriceCents
	}
	return &base
}

func (c *planCover) id() *string {
	if c == nil {
		return nil
	}
	return &c.SubscriptionID
}

// planCoverage returns the client's running subscription when it covers the service on the appointment's day,
// its period still has uses left and the weekly cap isn't reached; nil otherwise. Cancelled appointments don't
// use the plan; no-shows do unless the plan says otherwise. excludeID is the appointment being edited.
func planCoverage(ctx context.Context, tx pgx.Tx, customerID *string, serviceID string, start time.Time, loc *time.Location, excludeID string) (*planCover, error) {
	if customerID == nil {
		return nil, nil
	}
	var c planCover
	var startedOn time.Time
	var period string
	var uses, maxWeek *int
	var noShowCounts bool
	// FOR UPDATE: two bookings at once can't both take the last use of the period
	err := tx.QueryRow(ctx, `
		SELECT sub.id, sub.started_on, p.period, p.uses_per_period, p.max_per_week, p.no_show_counts, p.commission_on_plan, p.name
		FROM client_subscriptions sub
		JOIN client_plans p ON p.id = sub.plan_id
		JOIN client_plan_services ps ON ps.plan_id = p.id AND ps.service_id = $2
		WHERE sub.customer_id = $1 AND sub.canceled_at IS NULL AND sub.started_on <= $3
		FOR UPDATE OF sub`, *customerID, serviceID, civil(start.In(loc))).
		Scan(&c.SubscriptionID, &startedOn, &period, &uses, &maxWeek, &noShowCounts, &c.Commission, &c.PlanName)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	// the current period isn't paid: the plan covers nothing until it is
	if paid, err := periodPaid(ctx, tx, c.SubscriptionID, period, startedOn, loc); err != nil || !paid {
		return nil, err
	}
	count := func(from, to time.Time) (int, error) {
		var n int
		err := tx.QueryRow(ctx, `
			SELECT count(*) FROM appointments
			WHERE client_subscription_id = $1 AND status <> 'CANCELLED' AND ($5 OR status <> 'NO_SHOW')
			  AND starts_at >= $2 AND starts_at < $3 AND id::text <> $4`,
			c.SubscriptionID, inZone(from, loc), inZone(to, loc), excludeID, noShowCounts).Scan(&n)
		return n, err
	}
	if uses != nil {
		used, err := count(planPeriod(period, startedOn, start.In(loc)))
		if err != nil || used >= *uses {
			return nil, err
		}
		left := *uses - used - 1
		c.Left = &left
	}
	if maxWeek != nil {
		used, err := count(calendarWeek(start.In(loc)))
		if err != nil || used >= *maxWeek {
			return nil, err
		}
	}
	return &c, nil
}

// ---- plans ----

type clientPlanOptions struct {
	Period       string `json:"period"`     // WEEK, FORTNIGHT or MONTH; empty = MONTH
	Uses         *int   `json:"uses"`       // per period; null = unlimited
	MaxPerWeek   *int   `json:"maxPerWeek"` // null = no cap
	Commission   bool   `json:"commission"`
	NoShowCounts bool   `json:"noShowCounts"`
}

type clientPlanInput struct {
	Name       string   `json:"name"`
	Price      float64  `json:"price"`
	ServiceIDs []string `json:"serviceIds"`
	clientPlanOptions
}

func (in *clientPlanInput) normalize() {
	in.Name = strings.TrimSpace(in.Name)
	if in.Period == "" {
		in.Period = periodMonth
	}
	seen := map[string]bool{}
	ids := in.ServiceIDs[:0]
	for _, id := range in.ServiceIDs {
		if id = strings.TrimSpace(id); id != "" && !seen[id] {
			seen[id] = true
			ids = append(ids, id)
		}
	}
	in.ServiceIDs = ids
}

func (in clientPlanInput) validate() error {
	switch {
	case in.Name == "":
		return errClientPlanNameRequired
	case utf8.RuneCountInString(in.Name) > 80:
		return errClientPlanNameTooLong
	case amountToCents(in.Price) < 1 || in.Price > maxServicePrice: // 0.001 rounds to nothing
		return errClientPlanInvalidPrice
	case in.Period != periodWeek && in.Period != periodFortnight && in.Period != periodMonth:
		return errClientPlanInvalidPeriod
	case in.Uses != nil && (*in.Uses < 1 || *in.Uses > maxClientPlanUses):
		return errClientPlanInvalidUses
	case in.MaxPerWeek != nil && (*in.MaxPerWeek < 1 || *in.MaxPerWeek > 7):
		return errClientPlanInvalidWeekly
	case len(in.ServiceIDs) == 0:
		return errClientPlanServicesRequired
	case len(in.ServiceIDs) > maxServicesListed:
		return errClientPlanInvalidService
	}
	return nil
}

type clientPlanResponse struct {
	ID          string   `json:"id"`
	Name        string   `json:"name"`
	Price       float64  `json:"price"`
	ServiceIDs  []string `json:"serviceIds"`
	IsActive    bool     `json:"isActive"`
	Subscribers int      `json:"subscribers"` // running subscriptions
	clientPlanOptions
}

func (s *Server) handleListClientPlans(w http.ResponseWriter, r *http.Request) {
	claims := claimsFrom(r)
	ctx := r.Context()
	plans := []clientPlanResponse{}
	err := database.WithTenant(ctx, s.db, claims.CompanyID, func(tx pgx.Tx) error {
		rows, err := tx.Query(ctx, `
			SELECT p.id, p.name, p.price_cents, p.period, p.uses_per_period, p.max_per_week, p.commission_on_plan, p.no_show_counts, p.is_active,
			       COALESCE((SELECT array_agg(ps.service_id::text) FROM client_plan_services ps WHERE ps.plan_id = p.id), '{}'),
			       (SELECT count(*) FROM client_subscriptions sub WHERE sub.plan_id = p.id AND sub.canceled_at IS NULL)
			FROM client_plans p
			ORDER BY p.is_active DESC, p.name, p.id
			LIMIT $1`, maxClientPlansListed)
		if err != nil {
			return err
		}
		plans, err = pgx.CollectRows(rows, func(row pgx.CollectableRow) (clientPlanResponse, error) {
			var p clientPlanResponse
			var cents int64
			err := row.Scan(&p.ID, &p.Name, &cents, &p.Period, &p.Uses, &p.MaxPerWeek, &p.Commission, &p.NoShowCounts, &p.IsActive, &p.ServiceIDs, &p.Subscribers)
			p.Price = centsToAmount(cents)
			return p, err
		})
		return err
	})
	if err != nil {
		s.logger.Error("list client plans", "err", err)
		writeError(w, http.StatusInternalServerError, errInternal)
		return
	}
	writeJSON(w, http.StatusOK, plans)
}

func (s *Server) handleCreateClientPlan(w http.ResponseWriter, r *http.Request) {
	s.saveClientPlan(w, r, "")
}

func (s *Server) handleUpdateClientPlan(w http.ResponseWriter, r *http.Request) {
	s.saveClientPlan(w, r, r.PathValue("id"))
}

func (s *Server) saveClientPlan(w http.ResponseWriter, r *http.Request, id string) {
	claims := claimsFrom(r)
	var in clientPlanInput
	if err := decodeJSON(w, r, &in); err != nil {
		writeError(w, http.StatusBadRequest, errInvalidBody)
		return
	}
	in.normalize()
	if err := in.validate(); err != nil {
		writeError(w, http.StatusBadRequest, asAPIError(err))
		return
	}

	ctx := r.Context()
	err := database.WithTenant(ctx, s.db, claims.CompanyID, func(tx pgx.Tx) error {
		if id == "" {
			err := tx.QueryRow(ctx, `
				INSERT INTO client_plans (company_id, name, price_cents, period, uses_per_period, max_per_week,
				                          commission_on_plan, no_show_counts)
				VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
				claims.CompanyID, in.Name, amountToCents(in.Price), in.Period, in.Uses, in.MaxPerWeek,
				in.Commission, in.NoShowCounts).Scan(&id)
			if err != nil {
				return err
			}
		} else {
			tag, err := tx.Exec(ctx, `
				UPDATE client_plans SET name = $1, price_cents = $2, period = $3, uses_per_period = $4,
				       max_per_week = $5, commission_on_plan = $6, no_show_counts = $7, is_active = true
				WHERE id = $8`, in.Name, amountToCents(in.Price), in.Period, in.Uses, in.MaxPerWeek,
				in.Commission, in.NoShowCounts, id)
			if err != nil {
				return err
			}
			if tag.RowsAffected() == 0 {
				return pgx.ErrNoRows
			}
			if _, err := tx.Exec(ctx, "DELETE FROM client_plan_services WHERE plan_id = $1", id); err != nil {
				return err
			}
		}
		// the services must exist in this company: the composite FK refuses anything else
		_, err := tx.Exec(ctx, `
			INSERT INTO client_plan_services (company_id, plan_id, service_id)
			SELECT $1, $2, unnest($3::uuid[])`, claims.CompanyID, id, in.ServiceIDs)
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && (pgErr.Code == "23503" || pgErr.Code == "22P02") {
			return newHTTPError(http.StatusBadRequest, errClientPlanInvalidService)
		}
		return err
	})
	switch {
	case writeHTTPError(w, err):
		return
	case isNotFound(err):
		writeError(w, http.StatusNotFound, errClientPlanNotFound)
		return
	case err != nil:
		s.logger.Error("save client plan", "err", err)
		writeError(w, http.StatusInternalServerError, errInternal)
		return
	}
	status := http.StatusOK
	if r.Method == http.MethodPost {
		status = http.StatusCreated
	}
	writeJSON(w, status, map[string]string{"id": id})
}

// handleDeleteClientPlan deletes a plan nobody ever used; one with subscriptions (even past ones) is
// only deactivated, so the history keeps its name. Running subscriptions keep working.
func (s *Server) handleDeleteClientPlan(w http.ResponseWriter, r *http.Request) {
	claims := claimsFrom(r)
	ctx := r.Context()
	id := r.PathValue("id")
	err := database.WithTenant(ctx, s.db, claims.CompanyID, func(tx pgx.Tx) error {
		var used bool
		if err := tx.QueryRow(ctx, "SELECT EXISTS (SELECT 1 FROM client_subscriptions WHERE plan_id = $1)", id).Scan(&used); err != nil {
			return err
		}
		q := "DELETE FROM client_plans WHERE id = $1"
		if used {
			q = "UPDATE client_plans SET is_active = false WHERE id = $1"
		}
		tag, err := tx.Exec(ctx, q, id)
		if err == nil && tag.RowsAffected() == 0 {
			return pgx.ErrNoRows
		}
		return err
	})
	if isNotFound(err) {
		writeError(w, http.StatusNotFound, errClientPlanNotFound)
		return
	}
	if err != nil {
		s.logger.Error("delete client plan", "err", err)
		writeError(w, http.StatusInternalServerError, errInternal)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// ---- subscribers ----

type planSubscriberResponse struct {
	ID          string  `json:"id"` // the subscription
	ClientID    string  `json:"clientId"`
	ClientName  string  `json:"clientName"`
	ClientPhone *string `json:"clientPhone"`
	PlanID      string  `json:"planId"`
	PlanName    string  `json:"planName"`
	Price       float64 `json:"price"`
	Period      string  `json:"period"`
	Uses        *int    `json:"uses"` // per period; null = unlimited
	StartedOn   string  `json:"startedOn"`
	PeriodStart string  `json:"periodStart"` // the current plan period, YYYY-MM-DD
	PeriodEnd   string  `json:"periodEnd"`   // last day, inclusive
	Used        int     `json:"used"`        // appointments covered this period (no-shows per the plan)
	Paid        bool    `json:"paid"`        // this period was marked as paid
	Link        string  `json:"link"`        // token of the personal booking link (?plano=)
	linkVersion int
}

// handleListPlanSubscribers lists running subscriptions with this plan month's usage and payment.
func (s *Server) handleListPlanSubscribers(w http.ResponseWriter, r *http.Request) {
	claims := claimsFrom(r)
	ctx := r.Context()
	subs := []planSubscriberResponse{}
	err := database.WithTenant(ctx, s.db, claims.CompanyID, func(tx pgx.Tx) error {
		prefs, err := loadCompanyPrefs(ctx, tx, claims.CompanyID)
		if err != nil {
			return err
		}
		subs, err = loadPlanSubscribers(ctx, tx, prefs.loc, "")
		return err
	})
	for i := range subs {
		subs[i].Link = s.planLinkToken(subs[i].ID, subs[i].linkVersion)
	}
	if err != nil {
		s.logger.Error("list plan subscribers", "err", err)
		writeError(w, http.StatusInternalServerError, errInternal)
		return
	}
	writeJSON(w, http.StatusOK, subs)
}

// loadPlanSubscribers reads running subscriptions (one if onlyID is set) with usage and payment of the
// plan month holding today. Three queries in total, whatever the number of subscribers.
func loadPlanSubscribers(ctx context.Context, tx pgx.Tx, loc *time.Location, onlyID string) ([]planSubscriberResponse, error) {
	rows, err := tx.Query(ctx, `
		SELECT sub.id, c.id, c.name, c.phone, p.id, p.name, p.price_cents, p.period, p.uses_per_period, p.no_show_counts, sub.started_on, sub.link_version
		FROM client_subscriptions sub
		JOIN customers c ON c.id = sub.customer_id
		JOIN client_plans p ON p.id = sub.plan_id
		WHERE sub.canceled_at IS NULL AND ($1 = '' OR sub.id::text = $1)
		ORDER BY c.name, sub.id
		LIMIT $2`, onlyID, maxPlanSubscribers)
	if err != nil {
		return nil, err
	}
	today := civil(time.Now().In(loc))
	var ids []string
	var froms, tos []time.Time
	var monthStarts []time.Time
	var noShows []bool
	subs, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (planSubscriberResponse, error) {
		var s planSubscriberResponse
		var cents int64
		var started time.Time
		var noShowCounts bool
		if err := row.Scan(&s.ID, &s.ClientID, &s.ClientName, &s.ClientPhone, &s.PlanID, &s.PlanName, &cents,
			&s.Period, &s.Uses, &noShowCounts, &started, &s.linkVersion); err != nil {
			return s, err
		}
		from, to := planPeriod(s.Period, started, today)
		s.Price = centsToAmount(cents)
		s.StartedOn = started.Format(dateLayout)
		s.PeriodStart, s.PeriodEnd = from.Format(dateLayout), to.AddDate(0, 0, -1).Format(dateLayout)
		ids = append(ids, s.ID)
		froms, tos = append(froms, inZone(from, loc)), append(tos, inZone(to, loc))
		monthStarts = append(monthStarts, from)
		noShows = append(noShows, noShowCounts)
		return s, nil
	})
	if err != nil || len(subs) == 0 {
		return subs, err
	}

	used := map[string]int{}
	rows, err = tx.Query(ctx, `
		SELECT m.id::text, count(a.id)
		FROM unnest($1::uuid[], $2::timestamptz[], $3::timestamptz[], $4::bool[]) AS m(id, f, t, ns)
		JOIN appointments a ON a.client_subscription_id = m.id AND a.status <> 'CANCELLED'
		     AND (m.ns OR a.status <> 'NO_SHOW') AND a.starts_at >= m.f AND a.starts_at < m.t
		GROUP BY m.id`, ids, froms, tos, noShows)
	if err != nil {
		return nil, err
	}
	for rows.Next() {
		var id string
		var n int
		if err := rows.Scan(&id, &n); err != nil {
			return nil, err
		}
		used[id] = n
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	paid := map[string]bool{}
	rows, err = tx.Query(ctx, `
		SELECT pay.subscription_id::text
		FROM unnest($1::uuid[], $2::date[]) AS m(id, d)
		JOIN client_plan_payments pay ON pay.subscription_id = m.id AND pay.month_start = m.d`, ids, monthStarts)
	if err != nil {
		return nil, err
	}
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		paid[id] = true
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	for i := range subs {
		subs[i].Used, subs[i].Paid = used[subs[i].ID], paid[subs[i].ID]
	}
	return subs, nil
}

type subscribeInput struct {
	PlanID    string `json:"planId"`
	StartedOn string `json:"startedOn"` // YYYY-MM-DD; empty = today
}

// handleSubscribeClient puts a client on a plan (one running plan per client).
func (s *Server) handleSubscribeClient(w http.ResponseWriter, r *http.Request) {
	claims := claimsFrom(r)
	var in subscribeInput
	if err := decodeJSON(w, r, &in); err != nil {
		writeError(w, http.StatusBadRequest, errInvalidBody)
		return
	}
	in.PlanID, in.StartedOn = strings.TrimSpace(in.PlanID), strings.TrimSpace(in.StartedOn)

	ctx := r.Context()
	err := database.WithTenant(ctx, s.db, claims.CompanyID, func(tx pgx.Tx) error {
		prefs, err := loadCompanyPrefs(ctx, tx, claims.CompanyID)
		if err != nil {
			return err
		}
		started := civil(time.Now().In(prefs.loc))
		if in.StartedOn != "" {
			d, err := time.Parse(dateLayout, in.StartedOn)
			// a start far from today is a typo; a year back or ahead covers real cases
			if err != nil || d.Before(started.AddDate(-1, 0, 0)) || d.After(started.AddDate(1, 0, 0)) {
				return newHTTPError(http.StatusBadRequest, errClientPlanInvalidStart)
			}
			started = d
		}
		var active bool
		if err := tx.QueryRow(ctx, "SELECT is_active FROM client_plans WHERE id = $1", in.PlanID).Scan(&active); err != nil {
			if isNotFound(err) {
				return newHTTPError(http.StatusNotFound, errClientPlanNotFound)
			}
			return err
		}
		if !active {
			return newHTTPError(http.StatusBadRequest, errClientPlanInactive)
		}
		_, err = tx.Exec(ctx, `
			INSERT INTO client_subscriptions (company_id, customer_id, plan_id, started_on)
			VALUES ($1, $2, $3, $4)`, claims.CompanyID, r.PathValue("id"), in.PlanID, started)
		return err
	})
	if writeHTTPError(w, err) {
		return
	}
	var pgErr *pgconn.PgError
	switch {
	case errors.As(err, &pgErr) && pgErr.Code == "23505":
		writeError(w, http.StatusConflict, errClientPlanAlreadySubscribed)
	case errors.As(err, &pgErr) && (pgErr.Code == "23503" || pgErr.Code == "22P02"):
		writeError(w, http.StatusNotFound, errClientNotFound)
	case err != nil:
		s.logger.Error("subscribe client", "err", err)
		writeError(w, http.StatusInternalServerError, errInternal)
	default:
		w.WriteHeader(http.StatusCreated)
	}
}

// handleCancelClientPlan ends the client's running plan. Past covered appointments keep their link.
func (s *Server) handleCancelClientPlan(w http.ResponseWriter, r *http.Request) {
	claims := claimsFrom(r)
	ctx := r.Context()
	err := database.WithTenant(ctx, s.db, claims.CompanyID, func(tx pgx.Tx) error {
		tag, err := tx.Exec(ctx, `
			UPDATE client_subscriptions SET canceled_at = now()
			WHERE customer_id = $1 AND canceled_at IS NULL`, r.PathValue("id"))
		if err == nil && tag.RowsAffected() == 0 {
			return pgx.ErrNoRows
		}
		return err
	})
	if isNotFound(err) {
		writeError(w, http.StatusNotFound, errClientPlanSubscriptionNotFound)
		return
	}
	if err != nil {
		s.logger.Error("cancel client plan", "err", err)
		writeError(w, http.StatusInternalServerError, errInternal)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// handleMarkPlanPaid marks the current plan period as paid: an income entry (category SUBSCRIPTIONS) dated
// today with the plan's price, so the money shows in the finance screen.
func (s *Server) handleMarkPlanPaid(w http.ResponseWriter, r *http.Request) {
	claims := claimsFrom(r)
	ctx := r.Context()
	err := database.WithTenant(ctx, s.db, claims.CompanyID, func(tx pgx.Tx) error {
		prefs, err := loadCompanyPrefs(ctx, tx, claims.CompanyID)
		if err != nil {
			return err
		}
		var started time.Time
		var cents int64
		var period, planName, clientName string
		err = tx.QueryRow(ctx, `
			SELECT sub.started_on, p.period, p.price_cents, p.name, c.name
			FROM client_subscriptions sub
			JOIN client_plans p ON p.id = sub.plan_id
			JOIN customers c ON c.id = sub.customer_id
			WHERE sub.id = $1 AND sub.canceled_at IS NULL
			FOR UPDATE OF sub`, r.PathValue("id")).Scan(&started, &period, &cents, &planName, &clientName)
		if isNotFound(err) {
			return newHTTPError(http.StatusNotFound, errClientPlanSubscriptionNotFound)
		}
		if err != nil {
			return err
		}
		today := civil(time.Now().In(prefs.loc))
		from, _ := planPeriod(period, started, today)

		var exists bool
		if err := tx.QueryRow(ctx, "SELECT EXISTS (SELECT 1 FROM client_plan_payments WHERE subscription_id = $1 AND month_start = $2)",
			r.PathValue("id"), from).Scan(&exists); err != nil {
			return err
		}
		if exists {
			return newHTTPError(http.StatusConflict, errClientPlanAlreadyPaid)
		}

		description := planName + ": " + clientName
		if utf8.RuneCountInString(description) > clientPlanDescription {
			description = string([]rune(description)[:clientPlanDescription])
		}
		var txID string
		if err := tx.QueryRow(ctx, `
			INSERT INTO transactions (company_id, type, category, description, amount_cents, occurred_on, created_by)
			VALUES ($1, 'INCOME', 'SUBSCRIPTIONS', $2, $3, $4, $5) RETURNING id`,
			claims.CompanyID, description, cents, today, claims.Subject).Scan(&txID); err != nil {
			return err
		}
		_, err = tx.Exec(ctx, `
			INSERT INTO client_plan_payments (company_id, subscription_id, month_start, transaction_id)
			VALUES ($1, $2, $3, $4)`, claims.CompanyID, r.PathValue("id"), from, txID)
		// two clicks at once: the second hits the primary key (the whole transaction rolls back)
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			return newHTTPError(http.StatusConflict, errClientPlanAlreadyPaid)
		}
		return err
	})
	if writeHTTPError(w, err) {
		return
	}
	if err != nil {
		s.logger.Error("mark plan paid", "err", err)
		writeError(w, http.StatusInternalServerError, errInternal)
		return
	}
	w.WriteHeader(http.StatusCreated)
}

// handleUnmarkPlanPaid undoes "paid" for the current plan period: deletes its income entry (and, by cascade,
// the payment).
func (s *Server) handleUnmarkPlanPaid(w http.ResponseWriter, r *http.Request) {
	claims := claimsFrom(r)
	ctx := r.Context()
	err := database.WithTenant(ctx, s.db, claims.CompanyID, func(tx pgx.Tx) error {
		prefs, err := loadCompanyPrefs(ctx, tx, claims.CompanyID)
		if err != nil {
			return err
		}
		var started time.Time
		var period string
		if err := tx.QueryRow(ctx, `
			SELECT sub.started_on, p.period FROM client_subscriptions sub JOIN client_plans p ON p.id = sub.plan_id
			WHERE sub.id = $1 AND sub.canceled_at IS NULL`, r.PathValue("id")).Scan(&started, &period); err != nil {
			if isNotFound(err) {
				return newHTTPError(http.StatusNotFound, errClientPlanSubscriptionNotFound)
			}
			return err
		}
		from, _ := planPeriod(period, started, civil(time.Now().In(prefs.loc)))
		tag, err := tx.Exec(ctx, `
			DELETE FROM transactions WHERE id = (
				SELECT transaction_id FROM client_plan_payments WHERE subscription_id = $1 AND month_start = $2)`,
			r.PathValue("id"), from)
		if err != nil {
			return err
		}
		if tag.RowsAffected() == 0 {
			return newHTTPError(http.StatusNotFound, errClientPlanNotPaid)
		}
		return nil
	})
	if writeHTTPError(w, err) {
		return
	}
	if err != nil {
		s.logger.Error("unmark plan paid", "err", err)
		writeError(w, http.StatusInternalServerError, errInternal)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
