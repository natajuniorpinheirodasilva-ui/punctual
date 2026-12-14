package httpapi

import (
	"context"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/json"
	"errors"
	"io"
	"net/http"

	"github.com/jackc/pgx/v5"

	"bizly-api/internal/asaas"
)

// handleAsaasWebhook: POST /webhooks/asaas. The event only says which subscription to look at (syncBilling).
// Asaas repeats an event until it gets a 2xx and stops the whole queue after 15 failures in a row, so only
// problems that may go away answer with an error.
func (s *Server) handleAsaasWebhook(w http.ResponseWriter, r *http.Request) {
	if s.billing == nil {
		writeError(w, http.StatusNotFound, errNotFound)
		return
	}
	got := sha256.Sum256([]byte(r.Header.Get("asaas-access-token")))
	if subtle.ConstantTimeCompare(got[:], s.billing.webhookToken[:]) != 1 {
		writeError(w, http.StatusUnauthorized, errNotAuthenticated)
		return
	}
	var event struct {
		Event   string `json:"event"`
		Payment *struct {
			ID           string `json:"id"`
			Subscription string `json:"subscription"`
			Customer     string `json:"customer"`
		} `json:"payment"`
		Subscription *struct {
			ID string `json:"id"`
		} `json:"subscription"`
	}
	raw, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 1<<20))
	if err != nil || json.Unmarshal(raw, &event) != nil {
		writeError(w, http.StatusBadRequest, errInvalidBody)
		return
	}
	subID, paymentID, customerID := "", "", ""
	if event.Payment != nil {
		subID, paymentID, customerID = event.Payment.Subscription, event.Payment.ID, event.Payment.Customer
	} else if event.Subscription != nil {
		subID = event.Subscription.ID
	}
	if subID == "" && paymentID == "" {
		w.WriteHeader(http.StatusNoContent) // nothing about a plan
		return
	}

	ctx, cancel := context.WithTimeout(context.WithoutCancel(r.Context()), billingTimeout)
	defer cancel()
	var companyID string
	// by customer too: a refund may come for a payment made before a plan change
	err = s.db.QueryRow(ctx, `SELECT company_id FROM subscriptions
		WHERE provider = $1 AND ($2 <> '' AND provider_subscription_id = $2 OR $3 <> '' AND upgrade_payment_id = $3
		      OR $4 <> '' AND provider_customer_id = $4)`,
		billingProvider, subID, paymentID, customerID).Scan(&companyID)
	if errors.Is(err, pgx.ErrNoRows) {
		// normal right after creating, changing plans or deleting an account; money moving here needs a person
		switch event.Event {
		case "PAYMENT_RECEIVED", "PAYMENT_CONFIRMED", "PAYMENT_REFUNDED", "PAYMENT_CHARGEBACK_REQUESTED":
			s.logger.Warn("billing: payment event not tied to a plan in use", "event", event.Event, "subscription", subID, "payment", paymentID)
		}
		w.WriteHeader(http.StatusNoContent)
		return
	}
	if err != nil {
		s.logger.Error("billing: webhook lookup", "err", err)
		writeError(w, http.StatusServiceUnavailable, errInternal)
		return
	}
	if err := s.syncCompanyBilling(ctx, companyID, false); err != nil {
		s.logger.Error("billing: webhook sync", "company", companyID, "event", event.Event, "err", err)
		if asaas.Temporary(err) {
			writeError(w, http.StatusServiceUnavailable, errInternal)
			return
		}
	}
	w.WriteHeader(http.StatusNoContent)
}
