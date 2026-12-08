package httpapi

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/binary"
	"errors"
	"net/http"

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
