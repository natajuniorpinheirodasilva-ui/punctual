package httpapi

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"bizly-api/internal/asaas"
	"bizly-api/internal/database"
)

// fakeAsaas keeps customers, subscriptions and payments in memory, with the same routes the client uses.
type fakeAsaas struct {
	mu       sync.Mutex
	n        int
	subs     map[string]asaas.SubscriptionInput // live ones
	payments map[string][]asaas.Payment         // by subscription
	cards    map[string]string                  // saved card token, by subscription
	noCards  bool                               // refuses saved cards
	down     bool
}

func (f *fakeAsaas) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.down {
		w.WriteHeader(http.StatusBadGateway)
		return
	}
	if r.Header.Get("access_token") != "key" || r.Header.Get("User-Agent") == "" {
		w.WriteHeader(http.StatusUnauthorized)
		return
	}
	f.n++
	switch {
	case r.Method == "POST" && r.URL.Path == "/customers":
		writeJSON(w, 200, map[string]string{"id": fmt.Sprintf("cus_%d_%d", time.Now().UnixNano(), f.n)})
	case r.Method == "POST" && r.URL.Path == "/subscriptions":
		var in asaas.SubscriptionInput
		_ = json.NewDecoder(r.Body).Decode(&in)
		if (in.BillingType == "CREDIT_CARD") != (in.CreditCardToken != "") || in.CreditCardToken != "" && f.noCards {
			writeJSON(w, 400, map[string]any{"errors": []map[string]string{{"code": "invalid_creditCard"}}})
			return
		}
		id := fmt.Sprintf("sub_%d_%d", time.Now().UnixNano(), f.n)
		if in.CreditCardToken != "" {
			f.cards[id] = in.CreditCardToken
		}
		f.subs[id] = in
		f.payments[id] = []asaas.Payment{{ID: "pay_" + id, Customer: in.Customer, DateCreated: billingDay(time.Now()).Format(dateLayout), Subscription: id, Status: "PENDING", Value: in.Value,
			DueDate: in.NextDueDate, OriginalDueDate: in.NextDueDate, InvoiceURL: "https://sandbox.asaas.com/i/" + id}}
		writeJSON(w, 200, asaas.Subscription{ID: id})
	case r.Method == "GET" && r.URL.Path == "/subscriptions":
		// returns everything on purpose: the client must never trust the filter before deleting
		data := []asaas.Subscription{}
		for id, in := range f.subs {
			data = append(data, asaas.Subscription{ID: id, ExternalReference: in.ExternalReference})
		}
		writeJSON(w, 200, map[string]any{"data": data})
	case r.Method == "GET" && strings.HasPrefix(r.URL.Path, "/subscriptions/"):
		id := strings.TrimPrefix(r.URL.Path, "/subscriptions/")
		sub := asaas.Subscription{ID: id, BillingType: f.subs[id].BillingType}
		if token := f.cards[id]; token != "" {
			sub.BillingType, sub.CreditCard.Token = "CREDIT_CARD", token
		}
		writeJSON(w, 200, sub)
	case r.Method == "DELETE" && strings.HasPrefix(r.URL.Path, "/subscriptions/"):
		id := strings.TrimPrefix(r.URL.Path, "/subscriptions/")
		if _, ok := f.subs[id]; !ok {
			w.WriteHeader(http.StatusNotFound)
			return
		}
		delete(f.subs, id)
		var kept []asaas.Payment
		for _, p := range f.payments[id] {
			if p.Status != "PENDING" && p.Status != "OVERDUE" {
				kept = append(kept, p)
			}
		}
		f.payments[id] = kept
		writeJSON(w, 200, map[string]any{"deleted": true, "id": id})
	case r.Method == "POST" && r.URL.Path == "/payments":
		var in asaas.PaymentInput
		_ = json.NewDecoder(r.Body).Decode(&in)
		p := asaas.Payment{ID: fmt.Sprintf("pay_%d_%d", time.Now().UnixNano(), f.n), Status: "PENDING", Value: in.Value,
			Customer: in.Customer, DateCreated: billingDay(time.Now()).Format(dateLayout),
			DueDate: in.DueDate, InvoiceURL: "https://sandbox.asaas.com/i/up"}
		f.payments[p.ID] = []asaas.Payment{p} // one-off charges are kept under their own id
		writeJSON(w, 200, p)
	case strings.HasPrefix(r.URL.Path, "/payments/"):
		id := strings.TrimPrefix(r.URL.Path, "/payments/")
		if len(f.payments[id]) == 0 {
			w.WriteHeader(http.StatusNotFound)
			return
		}
		if r.Method == "DELETE" {
			if f.payments[id][0].Status != "PENDING" {
				w.WriteHeader(http.StatusBadRequest)
				return
			}
			delete(f.payments, id)
			writeJSON(w, 200, map[string]any{"deleted": true})
			return
		}
		writeJSON(w, 200, f.payments[id][0])
	case r.Method == "GET" && r.URL.Path == "/payments" && r.URL.Query().Has("customer"):
		// every customer's on purpose, like the list of subscriptions
		data := []asaas.Payment{}
		for _, list := range f.payments {
			data = append(data, list...)
		}
		writeJSON(w, 200, map[string]any{"data": data})
	case r.Method == "GET" && r.URL.Path == "/payments":
		writeJSON(w, 200, map[string]any{"data": f.payments[r.URL.Query().Get("subscription")]})
	default:
		w.WriteHeader(http.StatusTeapot)
	}
}

func (f *fakeAsaas) setStatus(sub, status string) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.payments[sub][0].Status = status
}

func (f *fakeAsaas) live(companyID string) (ids []string) {
	f.mu.Lock()
	defer f.mu.Unlock()
	for id, in := range f.subs {
		if in.ExternalReference == companyID {
			ids = append(ids, id)
		}
	}
	return ids
}

// The whole payment flow over HTTP against a fake Asaas. Same setup as TestCleanupInactiveDB.
func TestBillingFlowDB(t *testing.T) {
	dbURL := os.Getenv("BIZLY_TEST_DB_URL")
	if dbURL == "" {
		t.Skip("BIZLY_TEST_DB_URL not set")
	}
	ctx := context.Background()
	pool, err := database.Connect(ctx, dbURL)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()

	fake := &fakeAsaas{subs: map[string]asaas.SubscriptionInput{}, payments: map[string][]asaas.Payment{}, cards: map[string]string{}}
	gateway := httptest.NewServer(fake)
	defer gateway.Close()

	const token = "webhook-token-0123456789-abcdefghijkl"
	var logs bytes.Buffer
	s := NewServer(pool, slog.New(slog.NewTextHandler(&logs, nil)), "test-secret-0123456789-abcdefghijkl", false, "")
	s.DisableRateLimits()
	s.EnableBilling(asaas.New(gateway.URL, "key"), token)
	s.billing.changes.off, s.billing.refreshes.off = true, true
	api := httptest.NewServer(s.Routes())
	defer api.Close()

	call := func(c *http.Client, method, path string, body any, header map[string]string) (int, map[string]any) {
		t.Helper()
		raw, _ := json.Marshal(body)
		req, _ := http.NewRequest(method, api.URL+"/api/v1"+path, bytes.NewReader(raw))
		for k, v := range header {
			req.Header.Set(k, v)
		}
		resp, err := c.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		defer resp.Body.Close()
		out := map[string]any{}
		answer, _ := io.ReadAll(resp.Body)
		_ = json.Unmarshal(answer, &out)
		return resp.StatusCode, out
	}
	run := time.Now().Format("150405.000000")
	owner := func(name string) (*http.Client, string) {
		t.Helper()
		jar, _ := cookiejar.New(nil)
		c := &http.Client{Jar: jar}
		email := fmt.Sprintf("billing-%s-%s@test.local", name, run)
		call(c, "POST", "/auth/register", map[string]string{"company_name": name, "name": "Dono", "email": email, "password": "senha-forte-123", "locale": "pt-BR"}, nil)
		if st, body := call(c, "POST", "/auth/login", map[string]string{"email": email, "password": "senha-forte-123"}, nil); st != 200 {
			t.Fatalf("login: %d %v", st, body)
		}
		_, me := call(c, "GET", "/auth/me", nil, nil)
		id := me["company_id"].(string)
		t.Cleanup(func() {
			if p, err := database.Connect(ctx, dbURL); err == nil {
				s2 := NewServer(p, s.logger, "x", false, "")
				_ = s2.deleteCompany(ctx, id)
				p.Close()
			}
		})
		return c, id
	}
	hook := func(event, sub, tok string) int {
		t.Helper()
		st, _ := call(http.DefaultClient, "POST", "/webhooks/asaas",
			map[string]any{"id": "evt_1", "event": event, "payment": map[string]any{"subscription": sub, "status": "RECEIVED", "extra": 1}},
			map[string]string{"asaas-access-token": tok})
		return st
	}
	plan := func(c *http.Client) string {
		t.Helper()
		_, sub := call(c, "GET", "/subscription", nil, nil)
		return fmt.Sprintf("%v %v", sub["plan_id"], sub["status"])
	}
	want := func(step, got, want string) {
		t.Helper()
		if got != want {
			t.Fatalf("%s: got %q, want %q\n%s", step, got, want, logs.String())
		}
	}
	code := func(st int, body map[string]any) string { return fmt.Sprintf("%d %v", st, body["code"]) }

	a, aID := owner("Pagante")
	b, bID := owner("Vizinho")
	const cpf = "529.982.247-25"

	// --- refused before anything is created
	want("no document", code(call(a, "POST", "/billing/subscribe", map[string]string{"plan_id": "SOLO"}, nil)), "400 billing.invalid_document")
	want("bad document", code(call(a, "POST", "/billing/subscribe", map[string]string{"plan_id": "SOLO", "cpf_cnpj": "123"}, nil)), "400 billing.invalid_document")
	want("free plan isn't sold", code(call(a, "POST", "/billing/subscribe", map[string]string{"plan_id": "FREE", "cpf_cnpj": cpf}, nil)), "400 billing.invalid_plan")
	want("not signed in", code(call(http.DefaultClient, "POST", "/billing/subscribe", map[string]string{"plan_id": "SOLO"}, nil)), "401 not_authenticated")
	if n := len(fake.live(aID)); n != 0 {
		t.Fatalf("%d subscriptions created by refused requests", n)
	}

	// --- subscribing at the same time (double click) makes one subscription
	var wg sync.WaitGroup
	for range 3 {
		wg.Go(func() {
			call(a, "POST", "/billing/subscribe", map[string]string{"plan_id": "SOLO", "cpf_cnpj": cpf}, nil)
		})
	}
	wg.Wait()
	subs := fake.live(aID)
	if len(subs) != 1 {
		t.Fatalf("%d live subscriptions after a double click\n%s", len(subs), logs.String())
	}
	solo := subs[0]
	want("trial goes on until paid", plan(a), "TEAM TRIALING")
	_, bill := call(a, "GET", "/billing", nil, nil)
	if inv, _ := bill["invoice"].(map[string]any); inv == nil || inv["amount"] != 49.9 || inv["url"] == "" || bill["state"] != "waiting" {
		t.Fatalf("billing after subscribing: %v", bill)
	}
	if due := fake.subs[solo].NextDueDate; due < time.Now().AddDate(0, 0, trialDays-2).Format(dateLayout) {
		t.Fatalf("first due date %s eats the trial", due)
	}

	// --- webhook: wrong token, forged "paid" (Asaas still says pending), unknown subscription
	want("wrong token", fmt.Sprint(hook("PAYMENT_RECEIVED", solo, "wrong")), "401")
	want("no token", fmt.Sprint(hook("PAYMENT_RECEIVED", solo, "")), "401")
	want("forged event", fmt.Sprint(hook("PAYMENT_RECEIVED", solo, token)), "204")
	want("a forged event gives nothing", plan(a), "TEAM TRIALING")
	want("unknown subscription", fmt.Sprint(hook("PAYMENT_RECEIVED", "sub_unknown", token)), "204")

	// --- paid: only this company changes; the same event again changes nothing
	fake.setStatus(solo, "RECEIVED")
	fake.down = true
	want("Asaas down: try again later", fmt.Sprint(hook("PAYMENT_RECEIVED", solo, token)), "503")
	fake.down = false
	for range 2 {
		want("paid event", fmt.Sprint(hook("PAYMENT_RECEIVED", solo, token)), "204")
		want("paid", plan(a), "SOLO ACTIVE")
	}
	want("the other company is untouched", plan(b), "TEAM TRIALING")
	_, other := call(b, "GET", "/billing", nil, nil)
	if other["has_customer"] != false || other["invoice"] != nil || other["state"] != "none" {
		t.Fatalf("the other owner sees billing that isn't theirs: %v", other)
	}

	// --- bigger plan: pay the difference, then it starts at once. Until paid, or if dropped, nothing changes
	upgradeID := func() string {
		t.Helper()
		var id *string
		if err := pool.QueryRow(ctx, "SELECT upgrade_payment_id FROM subscriptions WHERE company_id = $1", aID).Scan(&id); err != nil {
			t.Fatal(err)
		}
		if id == nil {
			return ""
		}
		return *id
	}
	state := func(body map[string]any) string { return fmt.Sprintf("%v %v", body["state"], body["plan_id"]) }
	_, body := call(a, "GET", "/billing", nil, nil)
	want("paid", state(body), "running SOLO")
	quote := body["upgrades"].(map[string]any)["BUSINESS"]
	_, body = call(a, "POST", "/billing/subscribe", map[string]string{"plan_id": "BUSINESS"}, nil)
	want("upgrade waits", state(body), "upgrade BUSINESS")
	if inv := body["invoice"].(map[string]any); inv["amount"] != quote || inv["url"] == "" {
		t.Fatalf("charged %v, the screen said %v", inv, quote)
	}
	first := upgradeID()
	want("double click keeps the charge", func() string {
		call(a, "POST", "/billing/subscribe", map[string]string{"plan_id": "BUSINESS"}, nil)
		return upgradeID()
	}(), first)
	want("forged upgrade event", fmt.Sprint(hookPayment(call, first, token)), "204")
	want("old plan until paid", plan(a), "SOLO ACTIVE")
	want("the old subscription goes on", fmt.Sprint(fake.live(aID)), fmt.Sprint([]string{solo}))
	_, body = call(a, "DELETE", "/billing/upgrade", nil, nil)
	want("gave up the upgrade", state(body)+upgradeID(), "running SOLO")

	_, body = call(a, "POST", "/billing/subscribe", map[string]string{"plan_id": "BUSINESS"}, nil)
	want("upgrade again", state(body), "upgrade BUSINESS")
	up := upgradeID()
	const card = "card-token-of-a"
	fake.cards[solo] = card // the first invoice was paid by card
	fake.setStatus(up, "RECEIVED")
	for range 2 {
		want("upgrade paid", fmt.Sprint(hookPayment(call, up, token)), "204")
	}
	want("bigger plan at once", plan(a), "BUSINESS ACTIVE")
	subs = fake.live(aID)
	if len(subs) != 1 || subs[0] == solo {
		t.Fatalf("after the upgrade: %v", subs)
	}
	if fake.subs[subs[0]].Value != 179.9 || fake.subs[subs[0]].NextDueDate < time.Now().AddDate(0, 0, trialDays+20).Format(dateLayout) {
		t.Fatalf("next months after the upgrade: %+v", fake.subs[subs[0]])
	}
	want("the saved card pays the new plan", fake.cards[subs[0]], card)
	want("late event of the old subscription", fmt.Sprint(hook("PAYMENT_RECEIVED", solo, token)), "204")
	want("doesn't bring the old plan back", plan(a), "BUSINESS ACTIVE")

	// --- smaller plan: scheduled, can be undone, nothing to pay now
	_, body = call(a, "POST", "/billing/subscribe", map[string]string{"plan_id": "TEAM"}, nil)
	want("scheduled", state(body), "scheduled TEAM")
	want("bigger plan until the end", plan(a), "BUSINESS ACTIVE")
	want("the saved card pays the smaller plan", fake.cards[fake.live(aID)[0]], card)
	fake.noCards = true // expired meanwhile: the change goes on, with an invoice to pay
	_, body = call(a, "POST", "/billing/subscribe", map[string]string{"plan_id": "BUSINESS"}, nil)
	want("stay", state(body), "running BUSINESS")
	business := fake.live(aID)[0]
	want("card refused: the owner picks how to pay", fake.subs[business].BillingType, "UNDEFINED")
	fake.noCards = false
	fake.cards[business] = card
	fake.setStatus(business, "CONFIRMED")
	if st, _ := call(a, "POST", "/billing/refresh", nil, nil); st != 200 {
		t.Fatalf("refresh: %d", st)
	}
	want("renewed", plan(a), "BUSINESS ACTIVE")

	// --- cancel and come back: no new charge before the paid period ends
	call(a, "POST", "/billing/cancel", nil, nil)
	want("canceled", plan(a), "BUSINESS CANCELED")
	_, body = call(a, "POST", "/billing/subscribe", map[string]string{"plan_id": "BUSINESS"}, nil)
	want("came back", state(body), "running BUSINESS")
	want("active again", plan(a), "BUSINESS ACTIVE")
	business = fake.live(aID)[0]
	want("canceling forgets the card", fake.subs[business].BillingType+fake.cards[business], "UNDEFINED")
	fake.setStatus(business, "CONFIRMED")

	// --- another company's subscription survives everything done here
	if st, body := call(b, "POST", "/billing/subscribe", map[string]string{"plan_id": "SOLO", "cpf_cnpj": cpf}, nil); st != 200 {
		t.Fatalf("second company: %d %v", st, body)
	}

	// --- cancel: charges stop, the paid period stays; a refund afterwards ends it
	if st, body := call(a, "POST", "/billing/cancel", nil, nil); st != 200 || body["state"] != "canceled" || body["until"] == nil {
		t.Fatalf("cancel: %d %v", st, body)
	}
	if n := len(fake.live(aID)); n != 0 {
		t.Fatalf("%d live subscriptions after canceling", n)
	}
	if n := len(fake.live(bID)); n != 1 {
		t.Fatalf("canceling one company left the other with %d subscriptions", n)
	}
	want("paid period kept", plan(a), "BUSINESS CANCELED")
	fake.setStatus(business, "REFUNDED")
	want("refund event", fmt.Sprint(hook("PAYMENT_REFUNDED", business, token)), "204")
	want("refunded", plan(a), "FREE FREE")

	// --- refunds after a plan change: the payments are no longer in the subscription in use
	c, cID := owner("Arrependido")
	call(c, "POST", "/billing/subscribe", map[string]string{"plan_id": "SOLO", "cpf_cnpj": cpf}, nil)
	oldSub := fake.live(cID)[0]
	fake.setStatus(oldSub, "CONFIRMED")
	call(c, "POST", "/billing/refresh", nil, nil)
	call(c, "POST", "/billing/subscribe", map[string]string{"plan_id": "TEAM"}, nil)
	var diff, customer string
	if err := pool.QueryRow(ctx, "SELECT upgrade_payment_id, provider_customer_id FROM subscriptions WHERE company_id = $1", cID).Scan(&diff, &customer); err != nil {
		t.Fatal(err)
	}
	fake.setStatus(diff, "CONFIRMED")
	call(c, "POST", "/billing/refresh", nil, nil)
	want("changed plans", plan(c), "TEAM ACTIVE")
	refund := func(payment string) int {
		t.Helper()
		fake.setStatus(payment, "REFUNDED")
		st, _ := call(http.DefaultClient, "POST", "/webhooks/asaas", map[string]any{"event": "PAYMENT_REFUNDED",
			"payment": map[string]any{"id": "pay_x", "customer": customer}}, map[string]string{"asaas-access-token": token})
		return st
	}
	want("only the difference refunded", fmt.Sprint(refund(diff)), "204")
	want("part of the money back: a person decides", plan(c), "TEAM ACTIVE")
	call(c, "POST", "/billing/subscribe", map[string]string{"plan_id": "BUSINESS"}, nil) // left unpaid
	want("all refunded", fmt.Sprint(refund(oldSub)), "204")
	want("the plan ends", plan(c), "FREE FREE")
	_, body = call(c, "GET", "/billing", nil, nil)
	want("the open upgrade charge goes too", fmt.Sprint(body["state"]), "none")
	if n := len(fake.live(cID)); n != 0 {
		t.Fatalf("%d subscriptions go on charging after the refund", n)
	}
	want("the neighbour isn't refunded", fmt.Sprint(len(fake.live(bID))), "1")

	// --- staff can't see or touch it
	if _, err := pool.Exec(ctx, "UPDATE memberships SET role = 'ADMIN' WHERE company_id = $1", bID); err != nil {
		t.Fatal(err)
	}
	for _, route := range []string{"GET /billing", "POST /billing/refresh", "POST /billing/subscribe", "DELETE /billing/upgrade", "POST /billing/cancel"} {
		method, path, _ := strings.Cut(route, " ")
		want("admin on "+route, code(call(b, method, path, map[string]string{"plan_id": "SOLO"}, nil)), "403 billing.owner_only")
	}

	if strings.Contains(logs.String(), "529982247") || strings.Contains(logs.String(), token) || strings.Contains(logs.String(), card) {
		t.Error("CPF, webhook token or card token in the log")
	}
}

func hookPayment(call func(*http.Client, string, string, any, map[string]string) (int, map[string]any), payment, token string) int {
	st, _ := call(http.DefaultClient, "POST", "/webhooks/asaas",
		map[string]any{"event": "PAYMENT_RECEIVED", "payment": map[string]any{"id": payment}}, map[string]string{"asaas-access-token": token})
	return st
}
