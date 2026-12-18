package httpapi

import (
	"context"
	"math"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"

	"bizly-api/internal/database"
)

// Deposit by Pix: the business may ask clients who book online for part of the price up front, paid to its own
// Pix key. Punctual never touches the money: it shows the key and a Pix code, and the team marks the deposit
// received when it shows up in the bank. A booking still waiting past its deadline is cancelled and its time
// is free again. Bookings made in the panel never ask for one.

const featureDeposit = "deposit"

const (
	depositExpireEvery = time.Minute
	depositMaxCents    = 1_000_000 // R$ 10.000
)

// depositSettings: GET/PUT /settings/booking/deposit (inside the booking settings).
type depositSettings struct {
	Enabled bool `json:"enabled"`
	// PERCENT of the price, or a FIXED amount (capped at the price)
	Kind    string  `json:"kind"`
	Percent int     `json:"percent"`
	Amount  float64 `json:"amount"`
	Minutes int     `json:"minutes"` // time the client has to pay
	KeyType string  `json:"keyType"` // CNPJ, EMAIL, PHONE, RANDOM (never CPF)
	Key     string  `json:"key"`
	Name    string  `json:"name"` // who receives, as the bank shows it
	City    string  `json:"city"`
}

// depositConfig is what the public booking needs (nil when the business asks for no deposit).
type depositConfig struct {
	kind    string
	value   int
	minutes int
	key     pixKey
}

// amountFor: the deposit for a price; 0 when nothing is due.
func (d *depositConfig) amountFor(priceCents int64) int64 {
	if d == nil || priceCents <= 0 {
		return 0
	}
	if d.kind == "FIXED" {
		return min(int64(d.value), priceCents)
	}
	return max(1, int64(math.Round(float64(priceCents)*float64(d.value)/100)))
}

func loadDepositSettings(ctx context.Context, tx pgx.Tx, companyID string) (depositSettings, error) {
	var d depositSettings
	var value int
	var keyType, key, name, city *string
	err := tx.QueryRow(ctx, `
		SELECT deposit_enabled, deposit_kind, deposit_value, deposit_minutes, pix_key_type, pix_key, pix_name, pix_city
		FROM companies WHERE id = $1`, companyID).
		Scan(&d.Enabled, &d.Kind, &value, &d.Minutes, &keyType, &key, &name, &city)
	d.Percent, d.Amount = 30, 0
	if d.Kind == "FIXED" {
		d.Amount = centsToAmount(int64(value))
	} else {
		d.Percent = value
	}
	d.KeyType, d.Key, d.Name, d.City = deref(keyType), deref(key), deref(name), deref(city)
	if _, ok := normalizePixKey(d.KeyType, d.Key); !ok { // a key of a type no longer accepted (CPF): ask again
		d.KeyType, d.Key, d.Enabled = "", "", false
	}
	return d, err
}

// validate cleans the input; the key, name and city may stay empty only while the deposit is off.
func (d *depositSettings) validate() error {
	d.Name = strings.Join(strings.Fields(d.Name), " ")
	d.City = strings.Join(strings.Fields(d.City), " ")
	if !d.Enabled { // off: the amount and deadline may be left blank; keep the defaults instead
		if d.Kind != "FIXED" {
			d.Kind = "PERCENT"
		}
		if d.Percent < 1 || d.Percent > 100 {
			d.Percent = 30
		}
		if d.Amount < 1 || d.Amount*100 > depositMaxCents {
			d.Amount = 20
		}
		if d.Minutes < 10 || d.Minutes > 1440 {
			d.Minutes = 60
		}
	}
	switch {
	case d.Kind == "PERCENT" && (d.Percent < 1 || d.Percent > 100),
		d.Kind == "FIXED" && (d.Amount < 1 || d.Amount*100 > depositMaxCents),
		d.Kind != "PERCENT" && d.Kind != "FIXED",
		d.Minutes < 10 || d.Minutes > 1440,
		utf8.RuneCountInString(d.Name) > 60, utf8.RuneCountInString(d.City) > 40:
		return errDepositInvalid
	}
	if strings.TrimSpace(d.Key) == "" {
		d.Key, d.KeyType = "", ""
	} else {
		key, ok := normalizePixKey(d.KeyType, d.Key)
		if !ok {
			return errDepositInvalidKey
		}
		d.Key = key
	}
	if d.Enabled && (d.Key == "" || pixText(d.Name, 25) == "" || pixText(d.City, 15) == "") {
		return errDepositNeedsKey
	}
	return nil
}

// handlePutDepositSettings: PUT /settings/booking/deposit (owner/admin, plans with the deposit).
func (s *Server) handlePutDepositSettings(w http.ResponseWriter, r *http.Request) {
	claims := claimsFrom(r)
	var in depositSettings
	if err := decodeJSON(w, r, &in); err != nil {
		writeError(w, http.StatusBadRequest, errInvalidBody)
		return
	}
	if err := in.validate(); err != nil {
		writeError(w, http.StatusBadRequest, asAPIError(err))
		return
	}
	value := in.Percent
	if in.Kind == "FIXED" {
		value = int(math.Round(in.Amount * 100))
	}
	ctx := r.Context()
	err := database.WithTenant(ctx, s.db, claims.CompanyID, func(tx pgx.Tx) error {
		var currency string
		if err := tx.QueryRow(ctx, "SELECT currency FROM companies WHERE id = $1", claims.CompanyID).Scan(&currency); err != nil {
			return err
		}
		if in.Enabled && currency != "BRL" { // Pix is Brazilian money only
			return newHTTPError(http.StatusBadRequest, errDepositNeedsBRL)
		}
		if in.Key == "" { // removing the key: not while a booking still waits for a Pix to it
			var waiting bool
			if err := tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM appointments WHERE deposit_cents IS NOT NULL
				AND deposit_paid_at IS NULL AND NOT deposit_expired AND status = 'SCHEDULED')`).Scan(&waiting); err != nil {
				return err
			}
			if waiting {
				return newHTTPError(http.StatusConflict, errDepositKeyInUse)
			}
		}
		_, err := tx.Exec(ctx, `
			UPDATE companies SET deposit_enabled = $2, deposit_kind = $3, deposit_value = $4, deposit_minutes = $5,
			       pix_key_type = $6, pix_key = $7, pix_name = $8, pix_city = $9
			WHERE id = $1`, claims.CompanyID, in.Enabled, in.Kind, value, in.Minutes,
			nullIfEmpty(in.KeyType), nullIfEmpty(in.Key), nullIfEmpty(in.Name), nullIfEmpty(in.City))
		return err
	})
	if writeHTTPError(w, err) {
		return
	}
	if err != nil {
		s.logger.Error("put deposit settings", "err", err)
		writeError(w, http.StatusInternalServerError, errInternal)
		return
	}
	b, err := s.loadBookingSettings(ctx, claims.CompanyID)
	if err != nil {
		s.logger.Error("put deposit settings: reload", "err", err)
		writeError(w, http.StatusInternalServerError, errInternal)
		return
	}
	writeJSON(w, http.StatusOK, b)
}

// ---------- on the appointment ----------

// appointmentDeposit: the panel's view of an appointment's deposit.
type appointmentDeposit struct {
	Amount  float64    `json:"amount"`
	DueAt   *time.Time `json:"dueAt"`
	PaidAt  *time.Time `json:"paidAt"`
	Expired bool       `json:"expired"` // cancelled because it didn't come in time
}

func (r appointmentRow) deposit() *appointmentDeposit {
	if r.DepositCents == nil {
		return nil
	}
	return &appointmentDeposit{Amount: centsToAmount(*r.DepositCents), DueAt: r.DepositDueAt, PaidAt: r.DepositPaidAt,
		Expired: r.DepositExpired}
}

// depositWaiting: asked, not paid, and still only scheduled (a team member who confirms it keeps it).
func (r appointmentRow) depositWaiting() bool {
	return r.DepositCents != nil && r.DepositPaidAt == nil && !r.DepositExpired && r.Status == "SCHEDULED"
}

// publicDeposit: what the client sees to pay (confirmation and their appointment link).
type publicDeposit struct {
	Amount  float64    `json:"amount"`
	Rest    float64    `json:"rest"` // the rest of the price, paid at the appointment (the deposit is part of it)
	DueAt   *time.Time `json:"dueAt"`
	Paid    bool       `json:"paid"`
	Expired bool       `json:"expired"` // not paid in time: the appointment was cancelled
	// set while it is still waiting: how to pay
	PixCode string `json:"pixCode,omitempty"` // "copia e cola", also drawn as the QR code
	KeyType string `json:"keyType,omitempty"`
	Key     string `json:"key,omitempty"`
	Name    string `json:"name,omitempty"`
	Ref     string `json:"ref,omitempty"` // shows in the business's statement
}

func newPublicDeposit(r appointmentRow, key *pixKey, now time.Time) *publicDeposit {
	if r.DepositCents == nil {
		return nil
	}
	d := &publicDeposit{Amount: centsToAmount(*r.DepositCents), Rest: centsToAmount(max(0, r.PriceCents-*r.DepositCents)),
		DueAt: r.DepositDueAt, Paid: r.DepositPaidAt != nil}
	waiting := r.depositWaiting()
	d.Expired = r.DepositExpired || (waiting && r.DepositDueAt != nil && !now.Before(*r.DepositDueAt))
	if waiting && !d.Expired && key != nil && key.Key != "" {
		d.Ref = depositRef(r.ID)
		d.PixCode = pixPayload(*key, *r.DepositCents, d.Ref)
		d.KeyType, d.Key, d.Name = key.Type, key.Key, key.Name
	}
	return d
}

// loadPixKey reads the business's key (also after the deposit was turned off: old bookings still show it).
func loadPixKey(ctx context.Context, tx pgx.Tx, companyID string) (*pixKey, error) {
	var keyType, key, name, city *string
	err := tx.QueryRow(ctx, "SELECT pix_key_type, pix_key, pix_name, pix_city FROM companies WHERE id = $1", companyID).
		Scan(&keyType, &key, &name, &city)
	if err != nil || key == nil {
		return nil, err
	}
	if _, ok := normalizePixKey(deref(keyType), *key); !ok { // no longer accepted (CPF): never shown
		return nil, nil
	}
	return &pixKey{Type: deref(keyType), Key: *key, Name: deref(name), City: deref(city)}, nil
}

// handleSetDeposit: POST /appointments/{id}/deposit marks it received; DELETE undoes it. Same people who may
// change the appointment's status.
func (s *Server) handleSetDeposit(w http.ResponseWriter, r *http.Request) {
	claims := claimsFrom(r)
	id := r.PathValue("id")
	paid := r.Method == http.MethodPost
	ctx := r.Context()
	var prefs companyPrefs
	var saved appointmentRow
	err := database.WithTenant(ctx, s.db, claims.CompanyID, func(tx pgx.Tx) error {
		if err := lockCompany(ctx, tx, claims.CompanyID); err != nil {
			return err
		}
		var err error
		if prefs, err = loadCompanyPrefs(ctx, tx, claims.CompanyID); err != nil {
			return err
		}
		current, err := loadAppointment(ctx, tx, id)
		if err != nil {
			return err
		}
		if err := checkOwnSchedule(ctx, tx, claims.Role, claims.Subject, claims.CompanyID, current.StaffID); err != nil {
			return err
		}
		if current.DepositCents == nil {
			return newHTTPError(http.StatusConflict, errDepositNone)
		}
		if paid && current.DepositPaidAt == nil {
			if current.DepositExpired && current.Status == "CANCELLED" { // the time may be someone else's by now
				return newHTTPError(http.StatusConflict, errDepositCancelled)
			}
			_, err = tx.Exec(ctx, "UPDATE appointments SET deposit_paid_at = now() WHERE id = $1", id)
		} else if !paid && current.DepositPaidAt != nil {
			// back to waiting, with a fresh deadline so it isn't cancelled at once
			_, err = tx.Exec(ctx, `UPDATE appointments SET deposit_paid_at = NULL,
				deposit_due_at = GREATEST(deposit_due_at, now() + interval '1 hour') WHERE id = $1`, id)
		}
		if err != nil {
			return err
		}
		saved, err = loadAppointment(ctx, tx, id)
		return err
	})
	if s.writeAppointmentError(w, err, "set deposit") {
		return
	}
	writeJSON(w, http.StatusOK, saved.response(prefs.loc))
}

// ---------- expiry ----------

// expireDeposits cancels this company's bookings whose deposit didn't come in time (inside its tenant
// transaction) and tells the team. Returns the events to push after commit.
func expireDeposits(ctx context.Context, tx pgx.Tx, companyID string, loc *time.Location) ([]bookingEvent, error) {
	rows, err := tx.Query(ctx, appointmentSelect+`
		WHERE a.deposit_cents IS NOT NULL AND a.deposit_paid_at IS NULL AND NOT a.deposit_expired AND a.status = 'SCHEDULED'
		  AND a.deposit_due_at <= now()
		FOR UPDATE OF a`)
	if err != nil {
		return nil, err
	}
	expired, err := pgx.CollectRows(rows, pgx.RowToStructByName[appointmentRow])
	if err != nil || len(expired) == 0 {
		return nil, err
	}
	var events []bookingEvent
	for _, a := range expired {
		if _, err := tx.Exec(ctx, "UPDATE appointments SET status = 'CANCELLED', deposit_expired = true WHERE id = $1", a.ID); err != nil {
			return nil, err
		}
		e := managed{row: a, loc: loc}.event(eventDepositExpired, companyID)
		if err := addBookingNotifications(ctx, tx, e); err != nil {
			return nil, err
		}
		events = append(events, e)
	}
	return events, nil
}

// StartDepositExpiry frees, every minute, the times held by deposits that didn't come in time.
func (s *Server) StartDepositExpiry(ctx context.Context) {
	go func() {
		ticker := time.NewTicker(depositExpireEvery)
		defer ticker.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				s.expireAllDeposits(ctx)
			}
		}
	}()
}

func (s *Server) expireAllDeposits(ctx context.Context) {
	// companies has no RLS: only businesses with a key (it can't be removed while a booking waits for it)
	rows, err := s.db.Query(ctx, "SELECT id, timezone FROM companies WHERE pix_key IS NOT NULL")
	if err != nil {
		s.logger.Error("deposit expiry: companies", "err", err)
		return
	}
	type company struct{ id, tz string }
	list, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (company, error) {
		var c company
		return c, row.Scan(&c.id, &c.tz)
	})
	if err != nil {
		s.logger.Error("deposit expiry: companies scan", "err", err)
		return
	}
	for _, c := range list {
		loc, err := time.LoadLocation(c.tz)
		if err != nil {
			loc = time.UTC
		}
		var events []bookingEvent
		err = database.WithTenant(ctx, s.db, c.id, func(tx pgx.Tx) error {
			var due bool
			if err := tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM appointments WHERE deposit_cents IS NOT NULL
				AND deposit_paid_at IS NULL AND NOT deposit_expired AND status = 'SCHEDULED' AND deposit_due_at <= now())`).Scan(&due); err != nil || !due {
				return err
			}
			if err := lockCompany(ctx, tx, c.id); err != nil {
				return err
			}
			events, err = expireDeposits(ctx, tx, c.id, loc)
			return err
		})
		if err != nil {
			s.logger.Error("deposit expiry", "company", c.id, "err", err)
			continue
		}
		for _, e := range events {
			s.notifyBookingEvent(e)
		}
	}
}
