// Package asaas is a small client for the Asaas payment API (v3): customers, subscriptions and their payments.
package asaas

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
)

const (
	ProductionURL = "https://api.asaas.com/v3"
	SandboxURL    = "https://api-sandbox.asaas.com/v3"

	productionKeyPrefix = "$aact_prod_"
	sandboxKeyPrefix    = "$aact_hmlg_"
)

// BaseURL picks the environment from the key itself, so a sandbox key can never reach real money.
func BaseURL(key string) (string, error) {
	switch {
	case strings.HasPrefix(key, productionKeyPrefix):
		return ProductionURL, nil
	case strings.HasPrefix(key, sandboxKeyPrefix):
		return SandboxURL, nil
	}
	return "", errors.New("not an Asaas API key (expected $aact_prod_... or $aact_hmlg_...; in .env wrap it in single quotes)")
}

type Client struct {
	baseURL string
	key     string
	http    *http.Client
}

func New(baseURL, key string) *Client {
	return &Client{baseURL: baseURL, key: key, http: &http.Client{Timeout: 15 * time.Second}}
}

// Error is an answer from Asaas other than 2xx. It never holds the request (it may carry a CPF).
type Error struct {
	Status      int
	Code        string
	Description string
}

func (e *Error) Error() string {
	return fmt.Sprintf("asaas: status %d %s: %s", e.Status, e.Code, e.Description)
}

// Temporary: worth trying again later (network failure, rate limit, their side down, or our key refused).
func Temporary(err error) bool {
	var e *Error
	if !errors.As(err, &e) {
		return err != nil
	}
	return e.Status == http.StatusUnauthorized || e.Status == http.StatusForbidden ||
		e.Status == http.StatusTooManyRequests || e.Status >= 500
}

func isNotFound(err error) bool {
	var e *Error
	return errors.As(err, &e) && e.Status == http.StatusNotFound
}

type CustomerInput struct {
	Name              string `json:"name"`
	CpfCnpj           string `json:"cpfCnpj"`
	Email             string `json:"email,omitempty"`
	ExternalReference string `json:"externalReference"`
}

type SubscriptionInput struct {
	Customer          string  `json:"customer"`
	BillingType       string  `json:"billingType"`
	Value             float64 `json:"value"`
	NextDueDate       string  `json:"nextDueDate"` // YYYY-MM-DD
	Cycle             string  `json:"cycle"`
	Description       string  `json:"description"`
	ExternalReference string  `json:"externalReference"`
	// with BillingType CREDIT_CARD: a card this customer already used (Subscription.CreditCard)
	CreditCardToken string `json:"creditCardToken,omitempty"`
}

type Subscription struct {
	ID                string `json:"id"`
	ExternalReference string `json:"externalReference"`
	Deleted           bool   `json:"deleted"`
	BillingType       string `json:"billingType"`
	// set once an invoice is paid by card. The token charges it: never store nor log it
	CreditCard struct {
		Token string `json:"creditCardToken"`
	} `json:"creditCard"`
}

type Payment struct {
	ID                string  `json:"id"`
	Customer          string  `json:"customer"`
	Subscription      string  `json:"subscription"` // empty in a one-off charge
	DateCreated       string  `json:"dateCreated"`
	Status            string  `json:"status"`
	Value             float64 `json:"value"`
	DueDate           string  `json:"dueDate"`
	OriginalDueDate   string  `json:"originalDueDate"`
	PaymentDate       string  `json:"paymentDate"`
	ConfirmedDate     string  `json:"confirmedDate"`
	ClientPaymentDate string  `json:"clientPaymentDate"`
	InvoiceURL        string  `json:"invoiceUrl"`
	Deleted           bool    `json:"deleted"`
}

func (c *Client) CreateCustomer(ctx context.Context, in CustomerInput) (string, error) {
	var out struct {
		ID string `json:"id"`
	}
	if err := c.do(ctx, http.MethodPost, "/customers", in, &out); err != nil {
		return "", err
	}
	if out.ID == "" {
		return "", errors.New("asaas: customer created without id")
	}
	return out.ID, nil
}

func (c *Client) UpdateCustomer(ctx context.Context, id string, in CustomerInput) error {
	return c.do(ctx, http.MethodPut, "/customers/"+url.PathEscape(id), in, nil)
}

func (c *Client) CreateSubscription(ctx context.Context, in SubscriptionInput) (string, error) {
	var out Subscription
	if err := c.do(ctx, http.MethodPost, "/subscriptions", in, &out); err != nil {
		return "", err
	}
	if out.ID == "" {
		return "", errors.New("asaas: subscription created without id")
	}
	return out.ID, nil
}

// SavedCard is the token of the card that pays a subscription by itself; empty when it is paid by Pix or boleto.
func (c *Client) SavedCard(ctx context.Context, subscriptionID string) (string, error) {
	var out Subscription
	err := c.do(ctx, http.MethodGet, "/subscriptions/"+url.PathEscape(subscriptionID), nil, &out)
	if isNotFound(err) {
		return "", nil
	}
	if err != nil || out.Deleted || out.BillingType != "CREDIT_CARD" {
		return "", err
	}
	return out.CreditCard.Token, nil
}

// DeleteSubscription ends it and removes its unpaid payments. Already gone counts as done.
func (c *Client) DeleteSubscription(ctx context.Context, id string) error {
	err := c.do(ctx, http.MethodDelete, "/subscriptions/"+url.PathEscape(id), nil, nil)
	if isNotFound(err) {
		return nil
	}
	return err
}

// SubscriptionsOf lists the live subscriptions made with this externalReference.
func (c *Client) SubscriptionsOf(ctx context.Context, externalReference string) ([]Subscription, error) {
	var out struct {
		Data []Subscription `json:"data"`
	}
	q := url.Values{"externalReference": {externalReference}, "limit": {"100"}}
	if err := c.do(ctx, http.MethodGet, "/subscriptions?"+q.Encode(), nil, &out); err != nil {
		return nil, err
	}
	var live []Subscription
	for _, s := range out.Data {
		// checked again here: the caller deletes what this returns
		if s.ExternalReference == externalReference && !s.Deleted {
			live = append(live, s)
		}
	}
	return live, nil
}

// Payments lists a subscription's payments already generated (about eight years of monthly ones fit in a page).
func (c *Client) Payments(ctx context.Context, subscriptionID string) ([]Payment, error) {
	var out struct {
		Data []Payment `json:"data"`
	}
	q := url.Values{"subscription": {subscriptionID}, "limit": {"100"}}
	if err := c.do(ctx, http.MethodGet, "/payments?"+q.Encode(), nil, &out); err != nil {
		return nil, err
	}
	var payments []Payment
	for _, p := range out.Data {
		if p.Subscription == subscriptionID && !p.Deleted {
			payments = append(payments, p)
		}
	}
	return payments, nil
}

// CustomerPayments lists every payment of a customer, also those of subscriptions already removed.
func (c *Client) CustomerPayments(ctx context.Context, customerID string) ([]Payment, error) {
	var out struct {
		Data []Payment `json:"data"`
	}
	q := url.Values{"customer": {customerID}, "limit": {"100"}}
	if err := c.do(ctx, http.MethodGet, "/payments?"+q.Encode(), nil, &out); err != nil {
		return nil, err
	}
	var payments []Payment
	for _, p := range out.Data {
		if p.Customer == customerID && !p.Deleted {
			payments = append(payments, p)
		}
	}
	return payments, nil
}

type PaymentInput struct {
	Customer          string  `json:"customer"`
	BillingType       string  `json:"billingType"`
	Value             float64 `json:"value"`
	DueDate           string  `json:"dueDate"` // YYYY-MM-DD
	Description       string  `json:"description"`
	ExternalReference string  `json:"externalReference"`
}

// CreatePayment makes a one-off charge, outside any subscription.
func (c *Client) CreatePayment(ctx context.Context, in PaymentInput) (Payment, error) {
	var out Payment
	if err := c.do(ctx, http.MethodPost, "/payments", in, &out); err != nil {
		return out, err
	}
	if out.ID == "" {
		return out, errors.New("asaas: payment created without id")
	}
	return out, nil
}

// Payment reads one charge. Not there anymore = Deleted.
func (c *Client) Payment(ctx context.Context, id string) (Payment, error) {
	var out Payment
	err := c.do(ctx, http.MethodGet, "/payments/"+url.PathEscape(id), nil, &out)
	if isNotFound(err) {
		return Payment{ID: id, Deleted: true}, nil
	}
	return out, err
}

// DeletePayment removes an unpaid charge. Already gone counts as done.
func (c *Client) DeletePayment(ctx context.Context, id string) error {
	err := c.do(ctx, http.MethodDelete, "/payments/"+url.PathEscape(id), nil, nil)
	if isNotFound(err) {
		return nil
	}
	return err
}

func (c *Client) do(ctx context.Context, method, path string, body, dst any) error {
	var reader io.Reader
	if body != nil {
		raw, err := json.Marshal(body)
		if err != nil {
			return err
		}
		reader = bytes.NewReader(raw)
	}
	req, err := http.NewRequestWithContext(ctx, method, c.baseURL+path, reader)
	if err != nil {
		return err
	}
	req.Header.Set("access_token", c.key)
	req.Header.Set("User-Agent", "punctual")
	req.Header.Set("Content-Type", "application/json")

	resp, err := c.http.Do(req)
	if err != nil {
		return fmt.Errorf("asaas: %w", err)
	}
	defer resp.Body.Close()
	raw, err := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
	if err != nil {
		return fmt.Errorf("asaas: read answer: %w", err)
	}
	if resp.StatusCode < 200 || resp.StatusCode > 299 {
		e := &Error{Status: resp.StatusCode}
		var parsed struct {
			Errors []struct {
				Code        string `json:"code"`
				Description string `json:"description"`
			} `json:"errors"`
		}
		if json.Unmarshal(raw, &parsed) == nil && len(parsed.Errors) > 0 {
			e.Code, e.Description = parsed.Errors[0].Code, parsed.Errors[0].Description
		}
		return e
	}
	if dst == nil {
		return nil
	}
	if err := json.Unmarshal(raw, dst); err != nil {
		return fmt.Errorf("asaas: decode answer: %w", err)
	}
	return nil
}
