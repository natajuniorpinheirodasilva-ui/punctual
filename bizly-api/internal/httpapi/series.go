package httpapi

import (
	"context"
	"errors"
	"net/http"
	"slices"
	"time"

	"bizly-api/internal/database"

	"github.com/jackc/pgx/v5"
)

// Optional tools a business can turn off in settings (companies.features_off). Paid ones also need the plan.
const (
	toolWinback   = "winback"
	toolRecurring = "recurring"
	toolTabs      = "tabs"
)

var optionalTools = []string{toolWinback, toolRecurring, toolTabs}

type seriesSpec struct {
	companyID, userID, staffID string
	customerID                 *string
	clientName                 string
	svc                        resolvedService
	start                      time.Time
	duration                   time.Duration
	status                     string
	price                      *float64
	notes                      *string
	outsideHours, clientPlans  bool
	loc                        *time.Location
	repeat                     repeatInput
}

type seriesResult struct {
	firstID string
	Created int      `json:"created"`
	Skipped []string `json:"skipped"` // dates left out: busy or outside opening hours
}

// createSeries books a regular client: the first occurrence (already checked by the caller) and the next ones
// every EveryWeeks weeks at the same local time, skipping the dates that are busy or outside opening hours.
func createSeries(ctx context.Context, tx pgx.Tx, sp seriesSpec) (*seriesResult, error) {
	var seriesID string
	if err := tx.QueryRow(ctx, "SELECT gen_random_uuid()::text").Scan(&seriesID); err != nil {
		return nil, err
	}
	res := &seriesResult{Skipped: []string{}}
	y, m, d := sp.start.In(sp.loc).Date()
	h, mi, _ := sp.start.In(sp.loc).Clock()
	for k := 0; k < sp.repeat.Count; k++ {
		start := time.Date(y, m, d+7*sp.repeat.EveryWeeks*k, h, mi, 0, 0, sp.loc) // same wall time across DST
		end := start.Add(sp.duration)
		if k > 0 && !isInactiveStatus(sp.status) {
			if err := seriesSlotFree(ctx, tx, sp, start, end); err != nil {
				var he *httpError
				if !errors.As(err, &he) {
					return nil, err
				}
				res.Skipped = append(res.Skipped, start.Format(dateLayout))
				continue
			}
		}

		priceCents := sp.svc.priceCents
		if sp.price != nil {
			priceCents = amountToCents(*sp.price)
		}
		var cover *planCover
		if sp.clientPlans {
			var err error
			if cover, err = planCoverage(ctx, tx, sp.customerID, sp.svc.id, start, sp.loc, ""); err != nil {
				return nil, err
			}
		}
		if cover != nil {
			priceCents = 0
		}
		var id string
		err := tx.QueryRow(ctx, `
			INSERT INTO appointments (company_id, customer_id, client_name, service_id, staff_user_id, created_by,
			                          starts_at, ends_at, status, price_cents, notes, client_subscription_id,
			                          commission_base_cents, series_id)
			VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
			RETURNING id`,
			sp.companyID, sp.customerID, sp.clientName, sp.svc.id, sp.staffID, sp.userID,
			start, end, sp.status, priceCents, sp.notes, cover.id(), cover.commissionBase(sp.svc.priceCents),
			seriesID).Scan(&id)
		if err != nil {
			return nil, err
		}
		if k == 0 {
			res.firstID = id
		}
		res.Created++
	}
	return res, nil
}

func seriesSlotFree(ctx context.Context, tx pgx.Tx, sp seriesSpec, start, end time.Time) error {
	if err := checkConflict(ctx, tx, sp.staffID, start, end, "", sp.loc); err != nil {
		return err
	}
	if sp.outsideHours {
		return nil
	}
	if err := checkBusinessHours(ctx, tx, start, end, sp.loc); err != nil {
		return err
	}
	return checkStaffHours(ctx, tx, sp.staffID, start, end, sp.loc)
}

// handleCancelSeries cancels this appointment and the later ones of its series that haven't happened.
func (s *Server) handleCancelSeries(w http.ResponseWriter, r *http.Request) {
	claims := claimsFrom(r)
	if claims == nil {
		writeError(w, http.StatusUnauthorized, errNotAuthenticated)
		return
	}
	ctx := r.Context()
	var n int64
	err := database.WithTenant(ctx, s.db, claims.CompanyID, func(tx pgx.Tx) error {
		if err := lockCompany(ctx, tx, claims.CompanyID); err != nil {
			return err
		}
		cur, err := loadAppointment(ctx, tx, r.PathValue("id"))
		if err != nil {
			return err
		}
		if cur.SeriesID == nil {
			return newHTTPError(http.StatusBadRequest, errAppointmentNotInSeries)
		}
		if err := checkOwnSchedule(ctx, tx, claims.Role, claims.Subject, claims.CompanyID, cur.StaffID); err != nil {
			return err
		}
		tag, err := tx.Exec(ctx, `
			UPDATE appointments SET status = 'CANCELLED'
			WHERE series_id = $1 AND starts_at >= $2 AND status IN ('SCHEDULED', 'CONFIRMED')`,
			*cur.SeriesID, cur.StartsAt)
		n = tag.RowsAffected()
		return err
	})
	if s.writeAppointmentError(w, err, "cancel series") {
		return
	}
	writeJSON(w, http.StatusOK, map[string]int64{"cancelled": n})
}

// handleGetTools lists the optional tools and whether each is on.
func (s *Server) handleGetTools(w http.ResponseWriter, r *http.Request) {
	claims := claimsFrom(r)
	var off []string
	err := database.WithTenant(r.Context(), s.db, claims.CompanyID, func(tx pgx.Tx) error {
		return tx.QueryRow(r.Context(), "SELECT features_off FROM companies WHERE id = $1", claims.CompanyID).Scan(&off)
	})
	if err != nil {
		s.logger.Error("get tools", "err", err)
		writeError(w, http.StatusInternalServerError, errInternal)
		return
	}
	writeJSON(w, http.StatusOK, toolsState(off))
}

func toolsState(off []string) map[string]bool {
	out := map[string]bool{}
	for _, t := range optionalTools {
		out[t] = !slices.Contains(off, t)
	}
	return out
}

// handlePutTools takes {"winback": true, "recurring": false, ...}; unknown names are refused.
func (s *Server) handlePutTools(w http.ResponseWriter, r *http.Request) {
	claims := claimsFrom(r)
	var in map[string]bool
	if err := decodeJSON(w, r, &in); err != nil {
		writeError(w, http.StatusBadRequest, errInvalidBody)
		return
	}
	off := []string{}
	for name, on := range in {
		if !slices.Contains(optionalTools, name) {
			writeError(w, http.StatusBadRequest, errToolUnknown)
			return
		}
		if !on {
			off = append(off, name)
		}
	}
	slices.Sort(off)
	err := database.WithTenant(r.Context(), s.db, claims.CompanyID, func(tx pgx.Tx) error {
		_, err := tx.Exec(r.Context(), "UPDATE companies SET features_off = $2 WHERE id = $1", claims.CompanyID, off)
		return err
	})
	if err != nil {
		s.logger.Error("put tools", "err", err)
		writeError(w, http.StatusInternalServerError, errInternal)
		return
	}
	writeJSON(w, http.StatusOK, toolsState(off))
}
