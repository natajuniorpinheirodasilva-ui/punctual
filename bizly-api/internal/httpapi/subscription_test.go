package httpapi

import (
	"testing"
	"time"
)

func TestAccessFor(t *testing.T) {
	now := time.Date(2026, 12, 1, 12, 0, 0, 0, time.UTC)
	at := func(d time.Duration) *time.Time { v := now.Add(d); return &v }
	day := 24 * time.Hour

	tests := []struct {
		name        string
		status      string
		trialEndsAt *time.Time
		periodEnd   *time.Time
		want        string
	}{
		{"active", "ACTIVE", nil, nil, accessFull},
		{"trial running", "TRIALING", at(3 * day), nil, accessFull},
		{"trial ended", "TRIALING", at(-time.Minute), nil, accessReadOnly},
		{"trial without end date", "TRIALING", nil, nil, accessReadOnly},
		{"past due inside grace", "PAST_DUE", nil, at(-6 * day), accessFull},
		{"past due after grace", "PAST_DUE", nil, at(-8 * day), accessReadOnly},
		{"past due without period", "PAST_DUE", nil, nil, accessReadOnly},
		{"canceled, paid period left", "CANCELED", nil, at(10 * day), accessFull},
		{"canceled, period over", "CANCELED", nil, at(-time.Minute), accessReadOnly},
		{"canceled without period", "CANCELED", nil, nil, accessReadOnly},
		{"unknown status", "BANANA", nil, nil, accessReadOnly},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := accessFor(tt.status, tt.trialEndsAt, tt.periodEnd, now); got != tt.want {
				t.Errorf("accessFor(%s) = %s, want %s", tt.status, got, tt.want)
			}
		})
	}
}

func TestTeamOverLimit(t *testing.T) {
	one := 1
	if teamOverLimit(&one, 1) {
		t.Error("one person on the free plan: not over")
	}
	if !teamOverLimit(&one, 3) {
		t.Error("a team left from the trial: over, only the owner keeps working")
	}
	if teamOverLimit(nil, 50) {
		t.Error("no limit: never over")
	}
	if bookingQuotaFor(freePlanID, statusFree).monthly != 100 {
		t.Error("free plan quota")
	}
	if u := newBookingUsage("2026-12", 120, bookingQuotaFor(freePlanID, statusFree), true, true, "BRL"); u.Accepting || u.OverageEnabled {
		t.Error("the free plan has no pay as you go")
	}
}
