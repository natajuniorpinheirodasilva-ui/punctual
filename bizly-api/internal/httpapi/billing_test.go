package httpapi

import (
	"testing"
	"time"

	"bizly-api/internal/asaas"
)

func brDay(s string) time.Time {
	t, ok := parseBillingDate(s)
	if !ok {
		panic(s)
	}
	return t
}

func pay(status, due string) asaas.Payment {
	return asaas.Payment{Status: status, DueDate: due, OriginalDueDate: due, Value: 49.9, InvoiceURL: "https://sandbox.asaas.com/i/1"}
}

func TestReadPaymentsPeriod(t *testing.T) {
	moved := pay("OVERDUE", "2027-02-20")
	moved.OriginalDueDate = "2027-02-10"
	late := pay("RECEIVED", "2027-01-10")
	late.ClientPaymentDate = "2027-01-15"
	early := pay("CONFIRMED", "2027-01-10")
	early.ClientPaymentDate = "2027-01-02"

	tests := []struct {
		name     string
		payments []asaas.Payment
		now      string
		paid     bool
		end      string
		stale    bool
	}{
		{"nothing yet", nil, "2027-01-08", false, "", false},
		{"only pending", []asaas.Payment{pay("PENDING", "2027-01-10")}, "2027-01-08", false, "", false},
		{"paid", []asaas.Payment{pay("RECEIVED", "2027-01-10")}, "2027-01-11", true, "2027-02-10", false},
		{"paid early keeps the due date", []asaas.Payment{early}, "2027-01-03", true, "2027-02-10", false},
		{"first paid late counts from the payment", []asaas.Payment{late}, "2027-01-15", true, "2027-02-15", false},
		{"two paid", []asaas.Payment{pay("RECEIVED", "2027-02-10"), pay("RECEIVED", "2027-01-10")}, "2027-02-11", true, "2027-03-10", false},
		{"short month", []asaas.Payment{pay("RECEIVED", "2027-01-31")}, "2027-02-01", true, "2027-02-28", false},
		{"next invoice gives the exact day", []asaas.Payment{pay("RECEIVED", "2027-02-28"), pay("PENDING", "2027-03-31")}, "2027-03-01", true, "2027-03-31", false},
		{"moving the due date doesn't extend the plan", []asaas.Payment{pay("RECEIVED", "2027-01-10"), moved}, "2027-02-15", true, "2027-02-10", false},
		{"overdue 7 days", []asaas.Payment{pay("OVERDUE", "2027-01-10")}, "2027-01-17", false, "", false},
		{"overdue 8 days", []asaas.Payment{pay("OVERDUE", "2027-01-10")}, "2027-01-18", false, "", true},
		{"risk analysis isn't paid", []asaas.Payment{pay("AWAITING_RISK_ANALYSIS", "2027-01-10")}, "2027-01-10", false, "", false},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			st := readPayments(tt.payments, brDay(tt.now).Add(12*time.Hour))
			end := ""
			if st.paid {
				end = st.periodEnd.Format(dateLayout)
			}
			if st.paid != tt.paid || end != tt.end || st.stale != tt.stale {
				t.Errorf("paid=%v end=%s stale=%v, want %v %s %v", st.paid, end, st.stale, tt.paid, tt.end, tt.stale)
			}
		})
	}
}

func TestNextBilling(t *testing.T) {
	now := brDay("2027-01-20").Add(10 * time.Hour)
	at := func(s string) *time.Time { d := endOfDay(brDay(s)); return &d }
	str := func(s string) *string { return &s }
	row := func(plan, status string, end *time.Time) billingRow {
		return billingRow{PlanID: plan, Status: status, PeriodEnd: end, SubscriptionID: str("sub_1"), BillingPlanID: str("SOLO")}
	}
	canceled := row("SOLO", "CANCELED", at("2027-02-10"))
	canceled.CanceledAt = at("2027-01-15")

	tests := []struct {
		name         string
		row          billingRow
		payments     []asaas.Payment
		plan, status string
		endIt        bool
		access       string
	}{
		{"trial waits for the payment", row("TEAM", "TRIALING", nil), []asaas.Payment{pay("PENDING", "2027-01-25")}, "TEAM", "TRIALING", false, ""},
		{"free waits for the payment", row("FREE", "FREE", nil), []asaas.Payment{pay("PENDING", "2027-01-25")}, "FREE", "FREE", false, accessReadOnly},
		{"paid starts the plan from free", row("FREE", "FREE", nil), []asaas.Payment{pay("RECEIVED", "2027-01-25")}, "SOLO", "ACTIVE", false, accessFull},
		{"paid starts the plan", row("TEAM", "TRIALING", nil), []asaas.Payment{pay("RECEIVED", "2027-01-25")}, "SOLO", "ACTIVE", false, accessFull},
		{"renewal late, inside the grace", row("SOLO", "ACTIVE", at("2027-01-15")),
			[]asaas.Payment{pay("RECEIVED", "2026-12-15"), pay("OVERDUE", "2027-01-15")}, "SOLO", "PAST_DUE", false, accessFull},
		{"renewal abandoned", row("SOLO", "PAST_DUE", at("2027-01-05")),
			[]asaas.Payment{pay("RECEIVED", "2026-12-05"), pay("OVERDUE", "2027-01-05")}, "SOLO", "CANCELED", true, accessReadOnly},
		{"plan change waits, the paid plan goes on", row("TEAM", "ACTIVE", at("2027-02-10")),
			[]asaas.Payment{pay("PENDING", "2027-02-10")}, "TEAM", "ACTIVE", false, accessFull},
		{"plan change never paid", row("TEAM", "ACTIVE", at("2027-01-18")),
			[]asaas.Payment{pay("OVERDUE", "2027-01-18")}, "TEAM", "PAST_DUE", false, accessFull},
		{"refunded", row("SOLO", "ACTIVE", at("2027-02-10")), []asaas.Payment{pay("REFUNDED", "2027-01-10")}, "SOLO", "CANCELED", true, accessReadOnly},
		{"canceled keeps the paid period", canceled, []asaas.Payment{pay("RECEIVED", "2027-01-10")}, "SOLO", "CANCELED", false, accessFull},
		{"canceled then refunded", canceled, []asaas.Payment{pay("REFUNDED", "2027-01-10")}, "SOLO", "CANCELED", false, accessReadOnly},
		{"canceled, Asaas lists nothing: unchanged", canceled, nil, "SOLO", "CANCELED", false, accessFull},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			next, endIt := nextBilling(tt.row, readPayments(tt.payments, now), now)
			if next.PlanID != tt.plan || next.Status != tt.status || endIt != tt.endIt {
				t.Errorf("got %s %s endIt=%v, want %s %s %v", next.PlanID, next.Status, endIt, tt.plan, tt.status, tt.endIt)
			}
			if tt.access != "" {
				if got := accessFor(next.Status, nil, next.PeriodEnd, now); got != tt.access {
					t.Errorf("access %s, want %s (period end %v)", got, tt.access, next.PeriodEnd)
				}
			}
			if endIt && (next.InvoiceDue != nil || next.running()) {
				t.Error("an ended subscription has nothing to pay")
			}
		})
	}
}

func TestSmallerPlanPaidAheadWaits(t *testing.T) {
	end, solo, sub := endOfDay(brDay("2027-02-10")), "SOLO", "sub_1"
	row := billingRow{PlanID: "TEAM", Status: "ACTIVE", PeriodEnd: &end, SubscriptionID: &sub, BillingPlanID: &solo}
	payments := []asaas.Payment{pay("RECEIVED", "2027-02-10")}
	for day, plan := range map[string]string{"2027-01-20": "TEAM", "2027-02-10": "SOLO"} {
		now := brDay(day).Add(time.Hour)
		if next, _ := nextBilling(row, readPayments(payments, now), now); next.PlanID != plan || next.Status != "ACTIVE" {
			t.Errorf("%s: %s %s, want %s ACTIVE", day, next.PlanID, next.Status, plan)
		}
	}
}

func TestUpgradeCents(t *testing.T) {
	now := brDay("2027-01-11").Add(20 * time.Hour)
	end := func(s string) *time.Time { d := endOfDay(brDay(s)); return &d }
	tests := []struct {
		name     string
		row      billingRow
		from, to int64
		want     int64
	}{
		{"half a month left", billingRow{Status: "ACTIVE", PeriodEnd: end("2027-01-26")}, 4990, 9990, 2500},
		{"two months paid ahead", billingRow{Status: "ACTIVE", PeriodEnd: end("2027-03-12")}, 4990, 9990, 10000},
		{"canceled with days left", billingRow{Status: "CANCELED", PeriodEnd: end("2027-01-26")}, 4990, 9990, 2500},
		{"subscribed in the trial: free days aren't charged", billingRow{Status: "ACTIVE", TrialEndsAt: end("2027-01-26"), PeriodEnd: end("2027-02-25")}, 4990, 9990, 5000},
		{"Asaas minimum", billingRow{Status: "ACTIVE", PeriodEnd: end("2027-01-12")}, 4990, 9990, 500},
		{"last day: the new month starts anyway", billingRow{Status: "ACTIVE", PeriodEnd: end("2027-01-11")}, 4990, 9990, 0},
		{"smaller plan", billingRow{Status: "ACTIVE", PeriodEnd: end("2027-01-26")}, 9990, 4990, 0},
		{"trial", billingRow{Status: "TRIALING"}, 9990, 17990, 0},
		{"late", billingRow{Status: "PAST_DUE", PeriodEnd: end("2027-01-26")}, 4990, 9990, 0},
	}
	for _, tt := range tests {
		if got := upgradeCents(tt.row, tt.from, tt.to, now); got != tt.want {
			t.Errorf("%s: %d, want %d", tt.name, got, tt.want)
		}
	}
}

func TestFirstDue(t *testing.T) {
	now := brDay("2027-01-20").Add(23 * time.Hour)
	at := func(s string) *time.Time { d := brDay(s).Add(15 * time.Hour); return &d }
	tests := []struct {
		name string
		row  billingRow
		want string
	}{
		{"trial left", billingRow{Status: "TRIALING", TrialEndsAt: at("2027-02-05")}, "2027-02-05"},
		{"trial over", billingRow{Status: "TRIALING", TrialEndsAt: at("2027-01-01")}, "2027-01-22"},
		{"paid period left", billingRow{Status: "ACTIVE", PeriodEnd: at("2027-02-10")}, "2027-02-10"},
		{"canceled with period left", billingRow{Status: "CANCELED", PeriodEnd: at("2027-02-10")}, "2027-02-10"},
		{"late", billingRow{Status: "PAST_DUE", PeriodEnd: at("2027-01-18")}, "2027-01-22"},
	}
	for _, tt := range tests {
		if got := firstDue(tt.row, now).Format(dateLayout); got != tt.want {
			t.Errorf("%s: %s, want %s", tt.name, got, tt.want)
		}
	}
}

func TestSafeInvoiceURL(t *testing.T) {
	for _, ok := range []string{"https://www.asaas.com/i/1", "https://sandbox.asaas.com/i/1", "https://asaas.com/i/1"} {
		if safeInvoiceURL(ok) != ok {
			t.Errorf("%s must pass", ok)
		}
	}
	for _, bad := range []string{"", "http://www.asaas.com/i/1", "https://evilasaas.com/i/1", "https://asaas.com.evil.test/", "javascript:alert(1)"} {
		if safeInvoiceURL(bad) != "" {
			t.Errorf("%s must not pass", bad)
		}
	}
}

func TestValidDocument(t *testing.T) {
	// made-up numbers from public documentation
	for _, ok := range []string{"529.982.247-25", "11.222.333/0001-81", "12.ABC.345/01DE-35", "12.abc.345/01de-35"} {
		if !validDocument(cleanDocument(ok)) {
			t.Errorf("%s must be valid", ok)
		}
	}
	for _, bad := range []string{"", "529.982.247-24", "111.111.111-11", "11.222.333/0001-82", "5299822472", "A29.982.247-25", "00000000000000"} {
		if validDocument(cleanDocument(bad)) {
			t.Errorf("%s must be invalid", bad)
		}
	}
}

func TestChangedPlanRefunds(t *testing.T) {
	// paid on 10 Jan for 10 Jan - 10 Feb; moved up on 20 Jan; today is 25 Jan
	mk := func(sub, status, due, paid string) asaas.Payment {
		return asaas.Payment{Subscription: sub, Status: status, DueDate: due, OriginalDueDate: due, ClientPaymentDate: paid, DateCreated: "2026-12-05"}
	}
	month := func(status string) asaas.Payment { return mk("old", status, "2027-01-10", "2027-01-10") }
	diff := func(status string) asaas.Payment { return mk("", status, "2027-01-21", "2027-01-20") }
	next := mk("new", "PENDING", "2027-02-10", "")

	tests := []struct {
		name      string
		payments  []asaas.Payment
		all, some bool
	}{
		{"nothing refunded", []asaas.Payment{month("RECEIVED"), diff("CONFIRMED"), next}, false, false},
		{"both refunded", []asaas.Payment{month("REFUNDED"), diff("REFUNDED"), next}, true, false},
		{"chargeback of both", []asaas.Payment{month("CHARGEBACK_REQUESTED"), diff("CHARGEBACK_DISPUTE"), next}, true, false},
		{"only the difference", []asaas.Payment{month("RECEIVED"), diff("REFUNDED"), next}, false, true},
		{"only the month", []asaas.Payment{month("REFUNDED"), diff("RECEIVED"), next}, false, true},
		{"smaller plan scheduled, month refunded", []asaas.Payment{month("REFUNDED"), next}, true, false},
		{"older months paid don't count", []asaas.Payment{mk("old", "RECEIVED", "2026-12-10", "2026-12-10"), month("REFUNDED")}, true, false},
		{"difference of an older period doesn't count", []asaas.Payment{mk("", "RECEIVED", "2026-12-20", "2026-12-20"), month("REFUNDED")}, true, false},
		{"an old refund doesn't end today's plan", []asaas.Payment{mk("old", "REFUNDED", "2026-11-10", "2026-11-10"), month("RECEIVED")}, false, false},
		{"paid by hand, old refund", []asaas.Payment{mk("old", "REFUNDED", "2026-11-10", "2026-11-10"), next}, false, false},
		{"paid ahead in the trial", []asaas.Payment{mk("old", "REFUNDED", "2027-02-05", "2027-01-10"), diff("RECEIVED")}, false, true},
		{"unpaid difference is ignored", []asaas.Payment{month("REFUNDED"), diff("PENDING")}, true, false},
		{"no payments", nil, false, false},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			all, some := changedPlanRefunds(tt.payments, "new", brDay("2027-01-25").Add(12*time.Hour))
			if all != tt.all || some != tt.some {
				t.Errorf("all=%v some=%v, want %v %v", all, some, tt.all, tt.some)
			}
		})
	}
}
