package httpapi

import (
	"net/http"
	"time"

	"bizly-api/internal/database"

	"github.com/jackc/pgx/v5"
)

const (
	unresolvedDays   = 30 // older ones are left alone
	unresolvedListed = 30
)

type unresolvedResponse struct {
	Count int                   `json:"count"`
	Items []appointmentResponse `json:"items"` // most recent first
}

// handleListUnresolved: appointments that already ended but are still "scheduled"/"confirmed". They count as
// visits (winback, loyalty), so a no-show left like that inflates them: the dashboard asks to settle each one.
// Staff see only their own.
func (s *Server) handleListUnresolved(w http.ResponseWriter, r *http.Request) {
	claims := claimsFrom(r)
	ctx := r.Context()
	now := time.Now()
	var staff *string
	if claims.Role == "STAFF" {
		staff = &claims.Subject
	}
	out := unresolvedResponse{Items: []appointmentResponse{}}
	err := database.WithTenant(ctx, s.db, claims.CompanyID, func(tx pgx.Tx) error {
		prefs, err := loadCompanyPrefs(ctx, tx, claims.CompanyID)
		if err != nil {
			return err
		}
		const where = ` WHERE a.status IN ('SCHEDULED', 'CONFIRMED') AND a.ends_at <= $1 AND a.ends_at > $2
			AND ($3::uuid IS NULL OR a.staff_user_id = $3)`
		since := now.AddDate(0, 0, -unresolvedDays)
		if err := tx.QueryRow(ctx, "SELECT count(*) FROM appointments a"+where, now, since, staff).Scan(&out.Count); err != nil {
			return err
		}
		rows, err := tx.Query(ctx, appointmentSelect+where+" ORDER BY a.starts_at DESC LIMIT $4", now, since, staff, unresolvedListed)
		if err != nil {
			return err
		}
		list, err := pgx.CollectRows(rows, pgx.RowToStructByName[appointmentRow])
		for _, a := range list {
			out.Items = append(out.Items, a.response(prefs.loc))
		}
		return err
	})
	if err != nil {
		s.logger.Error("list unresolved", "err", err)
		writeError(w, http.StatusInternalServerError, errInternal)
		return
	}
	writeJSON(w, http.StatusOK, out)
}
