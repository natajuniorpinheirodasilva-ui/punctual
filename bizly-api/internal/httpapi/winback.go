package httpapi

import (
	"context"
	"math"
	"net/http"
	"slices"
	"time"

	"bizly-api/internal/database"

	"github.com/jackc/pgx/v5"
)

// Clients who stopped coming: regulars whose usual gap between visits has clearly passed and who have nothing
// booked. The owner sends each one a WhatsApp message (opened ready on the phone, no API) with the booking link.
// Paid feature: the free plan only sees how many there are.

const (
	winbackDefaultGap = 30  // days, for a client with a single visit
	winbackMinDays    = 21  // never sooner than this after the last visit
	winbackMaxDays    = 365 // older than this: gone, not "missing"
	winbackSnoozeDays = 14  // after a message, out of the list for this long
	winbackMaxListed  = 100
)

// winbackDue: the client's expected return (their average gap, 7 to 90 days; 30 with one visit) passed by half
// again, and at least winbackMinDays went by.
func winbackDue(visits int, avgGap float64, daysSince int) bool {
	expected := float64(winbackDefaultGap)
	if visits > 1 {
		expected = math.Min(90, math.Max(7, avgGap))
	}
	return daysSince >= winbackMinDays && daysSince <= winbackMaxDays && float64(daysSince) >= expected*1.5
}

type winbackClient struct {
	ID        string  `json:"id"`
	Name      string  `json:"name"`
	Phone     *string `json:"phone"`
	Visits    int     `json:"visits"`
	LastVisit string  `json:"lastVisit"` // YYYY-MM-DD
	DaysSince int     `json:"daysSince"`
	AvgGap    *int    `json:"avgGap"` // days between visits; null with one visit
}

type winbackResponse struct {
	Off     bool            `json:"off"`
	Count   int             `json:"count"`
	Items   []winbackClient `json:"items"`  // empty on the free plan
	Locked  bool            `json:"locked"` // free plan: only the count
	Slug    string          `json:"slug"`   // for the booking link in the message
	Enabled bool            `json:"bookingEnabled"`
}

func (s *Server) handleListWinback(w http.ResponseWriter, r *http.Request) {
	claims := claimsFrom(r)
	ctx := r.Context()
	paid, err := s.hasFeature(ctx, claims.CompanyID, featureWinback)
	if err != nil {
		s.logger.Error("winback: plan", "err", err)
		writeError(w, http.StatusInternalServerError, errInternal)
		return
	}
	out := winbackResponse{Items: []winbackClient{}, Locked: !paid}
	err = database.WithTenant(ctx, s.db, claims.CompanyID, func(tx pgx.Tx) error {
		prefs, err := loadCompanyPrefs(ctx, tx, claims.CompanyID)
		if err != nil {
			return err
		}
		var slug *string
		if err := tx.QueryRow(ctx, "SELECT slug, booking_enabled FROM companies WHERE id = $1", claims.CompanyID).Scan(&slug, &out.Enabled); err != nil {
			return err
		}
		if slug != nil {
			out.Slug = *slug
		}
		if out.Off = prefs.isOff(toolWinback); out.Off {
			return nil // turned off in settings: the dashboard hides the card
		}
		list, err := loadWinback(ctx, tx, prefs.loc)
		out.Count = len(list)
		if paid {
			out.Items = list[:min(len(list), winbackMaxListed)]
		}
		return err
	})
	if err != nil {
		s.logger.Error("winback: list", "err", err)
		writeError(w, http.StatusInternalServerError, errInternal)
		return
	}
	writeJSON(w, http.StatusOK, out)
}

// loadWinback: one query over the visits (past appointments that happened, one per day), then the rule in Go.
// Most loyal first.
func loadWinback(ctx context.Context, tx pgx.Tx, loc *time.Location) ([]winbackClient, error) {
	rows, err := tx.Query(ctx, `
		WITH v AS (
			SELECT customer_id, (starts_at AT TIME ZONE $1)::date AS d
			FROM appointments
			WHERE customer_id IS NOT NULL AND status NOT IN ('CANCELLED', 'NO_SHOW') AND starts_at < now()
			GROUP BY 1, 2
		), s AS (
			SELECT customer_id, count(*) AS n, min(d) AS first, max(d) AS last FROM v GROUP BY 1
		)
		SELECT c.id, c.name, c.phone, s.n, s.first, s.last
		FROM s JOIN customers c ON c.id = s.customer_id
		WHERE c.status = 'ACTIVE'
		  AND (c.winback_sent_at IS NULL OR c.winback_sent_at < now() - make_interval(days => $2))
		  AND NOT EXISTS (
			SELECT 1 FROM appointments f
			WHERE f.customer_id = c.id AND f.starts_at >= now() AND f.status NOT IN ('CANCELLED', 'NO_SHOW'))`,
		loc.String(), winbackSnoozeDays)
	if err != nil {
		return nil, err
	}
	today := civil(time.Now().In(loc))
	out := []winbackClient{}
	var c winbackClient
	var visits int
	var first, last time.Time
	_, err = pgx.ForEachRow(rows, []any{&c.ID, &c.Name, &c.Phone, &visits, &first, &last}, func() error {
		days := int(today.Sub(civil(last)).Hours() / 24)
		var gap float64
		if visits > 1 {
			gap = civil(last).Sub(civil(first)).Hours() / 24 / float64(visits-1)
		}
		if !winbackDue(visits, gap, days) {
			return nil
		}
		item := c
		item.Visits, item.DaysSince, item.LastVisit = visits, days, last.Format(dateLayout)
		if visits > 1 {
			g := int(math.Round(gap))
			item.AvgGap = &g
		}
		out = append(out, item)
		return nil
	})
	if err != nil {
		return nil, err
	}
	slices.SortFunc(out, func(a, b winbackClient) int {
		if a.Visits != b.Visits {
			return b.Visits - a.Visits
		}
		return a.DaysSince - b.DaysSince
	})
	return out, nil
}

// handleWinbackSent: the owner sent the message; the client leaves the list for winbackSnoozeDays.
func (s *Server) handleWinbackSent(w http.ResponseWriter, r *http.Request) {
	claims := claimsFrom(r)
	ctx := r.Context()
	err := database.WithTenant(ctx, s.db, claims.CompanyID, func(tx pgx.Tx) error {
		tag, err := tx.Exec(ctx, "UPDATE customers SET winback_sent_at = now() WHERE id = $1", r.PathValue("id"))
		if err == nil && tag.RowsAffected() == 0 {
			return pgx.ErrNoRows
		}
		return err
	})
	if isNotFound(err) {
		writeError(w, http.StatusNotFound, errClientNotFound)
		return
	}
	if err != nil {
		s.logger.Error("winback: sent", "err", err)
		writeError(w, http.StatusInternalServerError, errInternal)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
