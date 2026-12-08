package httpapi

import (
	"context"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"bizly-api/internal/database"

	"github.com/jackc/pgx/v5"
)

// Loyalty card: every Goal visits the client earns Reward (e.g. 10 haircuts -> 1 free). A visit is an
// appointment that happened (past, not cancelled or no-show), one per day, after the client's last
// redemption. Nothing is stored per visit: the count comes from the schedule. Paid feature.

type loyaltySettings struct {
	Enabled bool   `json:"enabled"`
	Goal    int    `json:"goal"`   // visits to earn the reward
	Reward  string `json:"reward"` // e.g. "1 corte grátis"
}

func (in *loyaltySettings) validate() error {
	in.Reward = strings.TrimSpace(in.Reward)
	if !in.Enabled {
		return nil
	}
	switch {
	case in.Goal < 2 || in.Goal > 50:
		return errLoyaltyInvalidGoal
	case in.Reward == "":
		return errLoyaltyRewardRequired
	case utf8.RuneCountInString(in.Reward) > 80:
		return errLoyaltyRewardTooLong
	}
	return nil
}

// loadLoyaltySettings: goal 0 = off.
func loadLoyaltySettings(ctx context.Context, tx pgx.Tx, companyID string) (loyaltySettings, error) {
	var goal *int
	var out loyaltySettings
	err := tx.QueryRow(ctx, "SELECT loyalty_goal, loyalty_reward FROM companies WHERE id = $1", companyID).Scan(&goal, &out.Reward)
	if goal != nil {
		out.Enabled, out.Goal = true, *goal
	}
	return out, err
}

// loyaltyStamps counts each client's visits since their last redemption (one query for any number of clients).
func loyaltyStamps(ctx context.Context, tx pgx.Tx, customerIDs []string, loc *time.Location) (map[string]int, error) {
	out := map[string]int{}
	if len(customerIDs) == 0 {
		return out, nil
	}
	rows, err := tx.Query(ctx, `
		SELECT a.customer_id::text, count(DISTINCT (a.starts_at AT TIME ZONE $2)::date)
		FROM appointments a
		WHERE a.customer_id = ANY($1::uuid[]) AND a.status NOT IN ('CANCELLED', 'NO_SHOW') AND a.starts_at < now()
		  AND a.starts_at > COALESCE((SELECT max(r.created_at) FROM loyalty_redemptions r WHERE r.customer_id = a.customer_id), '-infinity')
		GROUP BY a.customer_id`, customerIDs, loc.String())
	if err != nil {
		return nil, err
	}
	var id string
	var n int
	_, err = pgx.ForEachRow(rows, []any{&id, &n}, func() error {
		out[id] = n
		return nil
	})
	return out, err
}

type loyaltyCard struct {
	Enabled bool   `json:"enabled"`
	Stamps  int    `json:"stamps"`
	Goal    int    `json:"goal"`
	Reward  string `json:"reward"`
	Ready   bool   `json:"ready"` // the reward can be used now
}

// loadLoyaltyCard: the client's card, or Enabled = false when the plan lacks it or the business turned it off.
func loadLoyaltyCard(ctx context.Context, tx pgx.Tx, companyID, customerID string, paid bool, loc *time.Location) (loyaltyCard, error) {
	if !paid {
		return loyaltyCard{}, nil
	}
	set, err := loadLoyaltySettings(ctx, tx, companyID)
	if err != nil || !set.Enabled {
		return loyaltyCard{}, err
	}
	stamps, err := loyaltyStamps(ctx, tx, []string{customerID}, loc)
	if err != nil {
		return loyaltyCard{}, err
	}
	n := stamps[customerID]
	return loyaltyCard{Enabled: true, Stamps: n, Goal: set.Goal, Reward: set.Reward, Ready: n >= set.Goal}, nil
}

func (s *Server) handleGetLoyaltySettings(w http.ResponseWriter, r *http.Request) {
	claims := claimsFrom(r)
	ctx := r.Context()
	var out loyaltySettings
	err := database.WithTenant(ctx, s.db, claims.CompanyID, func(tx pgx.Tx) error {
		var err error
		out, err = loadLoyaltySettings(ctx, tx, claims.CompanyID)
		return err
	})
	if err != nil {
		s.logger.Error("loyalty settings", "err", err)
		writeError(w, http.StatusInternalServerError, errInternal)
		return
	}
	writeJSON(w, http.StatusOK, out)
}

func (s *Server) handlePutLoyaltySettings(w http.ResponseWriter, r *http.Request) {
	claims := claimsFrom(r)
	var in loyaltySettings
	if err := decodeJSON(w, r, &in); err != nil {
		writeError(w, http.StatusBadRequest, errInvalidBody)
		return
	}
	if err := in.validate(); err != nil {
		writeError(w, http.StatusBadRequest, asAPIError(err))
		return
	}
	var goal *int
	if in.Enabled {
		goal = &in.Goal
	}
	ctx := r.Context()
	err := database.WithTenant(ctx, s.db, claims.CompanyID, func(tx pgx.Tx) error {
		// companies has no RLS: filter by the token's company
		_, err := tx.Exec(ctx, "UPDATE companies SET loyalty_goal = $1, loyalty_reward = $2 WHERE id = $3", goal, in.Reward, claims.CompanyID)
		return err
	})
	if err != nil {
		s.logger.Error("loyalty settings: save", "err", err)
		writeError(w, http.StatusInternalServerError, errInternal)
		return
	}
	writeJSON(w, http.StatusOK, in)
}

// handleGetClientLoyalty: GET /clients/{id}/loyalty, for the client's card in the app (the whole team).
func (s *Server) handleGetClientLoyalty(w http.ResponseWriter, r *http.Request) {
	s.clientLoyalty(w, r, false)
}

// handleRedeemLoyalty: POST /clients/{id}/loyalty/redeem, the client used the reward; the count starts over.
func (s *Server) handleRedeemLoyalty(w http.ResponseWriter, r *http.Request) {
	s.clientLoyalty(w, r, true)
}

func (s *Server) clientLoyalty(w http.ResponseWriter, r *http.Request, redeem bool) {
	claims := claimsFrom(r)
	ctx := r.Context()
	paid, err := s.hasFeature(ctx, claims.CompanyID, featureLoyalty)
	if err != nil {
		s.logger.Error("loyalty: plan", "err", err)
		writeError(w, http.StatusInternalServerError, errInternal)
		return
	}
	id := r.PathValue("id")
	var card loyaltyCard
	err = database.WithTenant(ctx, s.db, claims.CompanyID, func(tx pgx.Tx) error {
		// FOR UPDATE: two taps on "use the reward" can't both count
		var found string
		if err := tx.QueryRow(ctx, "SELECT id FROM customers WHERE id = $1 FOR UPDATE", id).Scan(&found); err != nil {
			return err
		}
		prefs, err := loadCompanyPrefs(ctx, tx, claims.CompanyID)
		if err != nil {
			return err
		}
		if card, err = loadLoyaltyCard(ctx, tx, claims.CompanyID, id, paid, prefs.loc); err != nil || !redeem {
			return err
		}
		if !card.Ready {
			return newHTTPError(http.StatusConflict, errLoyaltyNotReady)
		}
		if _, err := tx.Exec(ctx, "INSERT INTO loyalty_redemptions (company_id, customer_id, created_by) VALUES ($1, $2, $3)",
			claims.CompanyID, id, claims.Subject); err != nil {
			return err
		}
		card.Stamps, card.Ready = 0, false
		return nil
	})
	if writeHTTPError(w, err) {
		return
	}
	if isNotFound(err) {
		writeError(w, http.StatusNotFound, errClientNotFound)
		return
	}
	if err != nil {
		s.logger.Error("loyalty: client", "err", err)
		writeError(w, http.StatusInternalServerError, errInternal)
		return
	}
	writeJSON(w, http.StatusOK, card)
}

type clientStamps struct {
	Stamps int `json:"stamps"`
	Goal   int `json:"goal"`
}

// fillLoyaltyStamps sets Stamps on a page of clients when the business has the card on.
func fillLoyaltyStamps(ctx context.Context, tx pgx.Tx, companyID string, clients []clientResponse) error {
	set, err := loadLoyaltySettings(ctx, tx, companyID)
	if err != nil || !set.Enabled || len(clients) == 0 {
		return err
	}
	prefs, err := loadCompanyPrefs(ctx, tx, companyID)
	if err != nil {
		return err
	}
	ids := make([]string, len(clients))
	for i, c := range clients {
		ids[i] = c.ID
	}
	stamps, err := loyaltyStamps(ctx, tx, ids, prefs.loc)
	if err != nil {
		return err
	}
	for i := range clients {
		clients[i].Loyalty = &clientStamps{Stamps: stamps[clients[i].ID], Goal: set.Goal}
	}
	return nil
}
