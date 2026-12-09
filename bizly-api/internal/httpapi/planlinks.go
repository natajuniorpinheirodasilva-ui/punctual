package httpapi

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/binary"
	"errors"
	"net/http"
	"strings"

	"bizly-api/internal/database"

	"github.com/jackc/pgx/v5"
)

// Personal booking link of a plan subscriber (/book/{slug}?plano={token}). The token is signed, not stored:
// subscription id + link version + HMAC. A new link bumps the version in the database; changing JWT_SECRET
// invalidates every link.

func (s *Server) planLinkKey() []byte {
	mac := hmac.New(sha256.New, []byte(s.jwtSecret))
	mac.Write([]byte("bizly plan link v1")) // its own key: an appointment token never passes as a plan token
	return mac.Sum(nil)
}

func (s *Server) planLinkToken(subscriptionID string, version int) string {
	id, ok := uuidBytes(subscriptionID)
	if !ok {
		return ""
	}
	payload := binary.BigEndian.AppendUint32(id, uint32(version))
	mac := hmac.New(sha256.New, s.planLinkKey())
	mac.Write(payload)
	return base64.RawURLEncoding.EncodeToString(append(payload, mac.Sum(nil)[:16]...))
}

// parsePlanLinkToken returns the subscription id and link version of a correctly signed token.
func (s *Server) parsePlanLinkToken(token string) (subscriptionID string, version int, ok bool) {
	raw, err := base64.RawURLEncoding.DecodeString(token)
	if err != nil || len(raw) != 36 {
		return "", 0, false
	}
	mac := hmac.New(sha256.New, s.planLinkKey())
	mac.Write(raw[:20])
	if !hmac.Equal(raw[20:], mac.Sum(nil)[:16]) {
		return "", 0, false
	}
	return uuidString(raw[:16]), int(binary.BigEndian.Uint32(raw[16:20])), true
}

// planLinkCustomer is the client of a valid, current personal link in this company (inside WithTenant, so
// another company's link finds nothing). ok = false for a missing, forged, old or cancelled link.
func (s *Server) planLinkCustomer(ctx context.Context, tx pgx.Tx, token string) (customerID string, ok bool, err error) {
	if token == "" {
		return "", false, nil
	}
	subID, version, valid := s.parsePlanLinkToken(token)
	if !valid {
		return "", false, nil
	}
	err = tx.QueryRow(ctx, `
		SELECT customer_id FROM client_subscriptions
		WHERE id = $1 AND link_version = $2 AND canceled_at IS NULL`, subID, version).Scan(&customerID)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", false, nil
	}
	return customerID, err == nil, err
}

// handleNewPlanLink replaces a subscriber's personal link; the old one stops working.
func (s *Server) handleNewPlanLink(w http.ResponseWriter, r *http.Request) {
	claims := claimsFrom(r)
	ctx := r.Context()
	var version int
	id := r.PathValue("id")
	err := database.WithTenant(ctx, s.db, claims.CompanyID, func(tx pgx.Tx) error {
		return tx.QueryRow(ctx, `
			UPDATE client_subscriptions SET link_version = link_version + 1
			WHERE id = $1 AND canceled_at IS NULL RETURNING link_version`, id).Scan(&version)
	})
	if isNotFound(err) {
		writeError(w, http.StatusNotFound, errClientPlanSubscriptionNotFound)
		return
	}
	if err != nil {
		s.logger.Error("new plan link", "err", err)
		writeError(w, http.StatusInternalServerError, errInternal)
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"link": s.planLinkToken(id, version)})
}

type planSettings struct {
	// online bookings use a plan only through the subscriber's personal link
	LinkOnly bool `json:"linkOnly"`
}

func (s *Server) handleGetPlanSettings(w http.ResponseWriter, r *http.Request) {
	claims := claimsFrom(r)
	var out planSettings
	ctx := r.Context()
	err := database.WithTenant(ctx, s.db, claims.CompanyID, func(tx pgx.Tx) error {
		return tx.QueryRow(ctx, "SELECT plan_link_only FROM companies WHERE id = $1", claims.CompanyID).Scan(&out.LinkOnly)
	})
	if err != nil {
		s.logger.Error("get plan settings", "err", err)
		writeError(w, http.StatusInternalServerError, errInternal)
		return
	}
	writeJSON(w, http.StatusOK, out)
}

func (s *Server) handleUpdatePlanSettings(w http.ResponseWriter, r *http.Request) {
	claims := claimsFrom(r)
	var in planSettings
	if err := decodeJSON(w, r, &in); err != nil {
		writeError(w, http.StatusBadRequest, errInvalidBody)
		return
	}
	ctx := r.Context()
	err := database.WithTenant(ctx, s.db, claims.CompanyID, func(tx pgx.Tx) error {
		_, err := tx.Exec(ctx, "UPDATE companies SET plan_link_only = $1 WHERE id = $2", in.LinkOnly, claims.CompanyID)
		return err
	})
	if err != nil {
		s.logger.Error("update plan settings", "err", err)
		writeError(w, http.StatusInternalServerError, errInternal)
		return
	}
	writeJSON(w, http.StatusOK, in)
}

type publicPlan struct {
	Name       string   `json:"name"`
	Period     string   `json:"period"`
	ServiceIDs []string `json:"serviceIds"`
	Left       *int     `json:"left"` // uses left in the current period; null = unlimited
	MaxPerWeek *int     `json:"maxPerWeek"`
	// only through a personal link: the client's first name, so the page can skip the contact step
	ClientName string `json:"clientName,omitempty"`
	// this period isn't paid: the page shows the plan but doesn't book (the client talks to the business)
	Unpaid bool `json:"unpaid"`
}

// handlePublicPlanCheck: POST /public/booking/{slug}/plan with the contact (or the personal link) typed in the
// first step. Answers the client's running plan so the page can show it before picking a service; never creates
// a client. Same matching as the booking itself, so what it shows is what the booking will do.
func (s *Server) handlePublicPlanCheck(w http.ResponseWriter, r *http.Request) {
	c, ok := s.publicRequest(w, r, s.planChecks)
	if !ok {
		return
	}
	var in publicBookingInput
	if err := decodeJSON(w, r, &in); err != nil {
		writeError(w, http.StatusBadRequest, errInvalidBody)
		return
	}
	in.normalize()

	ctx := r.Context()
	var plan *publicPlan
	var card *loyaltyCard
	err := database.WithTenant(ctx, s.db, c.id, func(tx pgx.Tx) error {
		customerID, viaLink := "", false
		if c.clientPlans { // the personal link is a client-plan thing
			var err error
			if customerID, viaLink, err = s.planLinkCustomer(ctx, tx, in.PlanLink); err != nil {
				return err
			}
		}
		if !viaLink {
			if in.Name == "" {
				return nil
			}
			var err error
			customerID, err = findBookingCustomer(ctx, tx, in.Email, in.Phone, in.Name)
			if errors.Is(err, pgx.ErrNoRows) {
				return nil
			}
			if err != nil {
				return err
			}
		}
		if c.loyalty {
			lc, err := loadLoyaltyCard(ctx, tx, c.id, customerID, true, c.loc)
			if err != nil {
				return err
			}
			if lc.Enabled {
				card = &lc
			}
		}
		if !c.clientPlans {
			return nil
		}
		if !viaLink {
			var linkOnly bool
			if err := tx.QueryRow(ctx, "SELECT plan_link_only FROM companies WHERE id = $1", c.id).Scan(&linkOnly); err != nil || linkOnly {
				return err
			}
		}
		var subID, clientName string
		var p publicPlan
		err := tx.QueryRow(ctx, `
			SELECT sub.id, (SELECT c.name FROM customers c WHERE c.id = sub.customer_id), p.name, p.period, p.max_per_week,
			       COALESCE((SELECT array_agg(ps.service_id::text) FROM client_plan_services ps WHERE ps.plan_id = p.id), '{}')
			FROM client_subscriptions sub JOIN client_plans p ON p.id = sub.plan_id
			WHERE sub.customer_id = $1 AND sub.canceled_at IS NULL`, customerID).
			Scan(&subID, &clientName, &p.Name, &p.Period, &p.MaxPerWeek, &p.ServiceIDs)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil
		}
		if err != nil {
			return err
		}
		subs, err := loadPlanSubscribers(ctx, tx, c.loc, subID)
		if err != nil || len(subs) == 0 {
			return err
		}
		p.Unpaid = !subs[0].Paid
		if u := subs[0].Uses; u != nil {
			left := max(0, *u-subs[0].Used)
			p.Left = &left
		}
		if viaLink {
			if f := strings.Fields(clientName); len(f) > 0 {
				p.ClientName = f[0]
			}
		}
		plan = &p
		return nil
	})
	if err != nil {
		s.logger.Error("public plan check", "err", err)
		writeError(w, http.StatusInternalServerError, errInternal)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"plan": plan, "loyalty": card})
}
