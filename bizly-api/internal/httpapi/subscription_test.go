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
		{"canceled", "CANCELED", nil, at(10 * day), accessReadOnly},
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

func TestFreeAccess(t *testing.T) {
	one := 1
	if freeAccess(&one, 1) != accessFull {
		t.Error("one person on the free plan: full access")
	}
	if freeAccess(&one, 3) != accessReadOnly {
		t.Error("a team left from the trial: read-only until it shrinks or subscribes")
	}
	if bookingQuotaFor(freePlanID, statusFree).monthly != 100 {
		t.Error("free plan quota")
	}
	if u := newBookingUsage("2026-12", 120, bookingQuotaFor(freePlanID, statusFree), true, true, "BRL"); u.Accepting || u.OverageEnabled {
		t.Error("the free plan has no pay as you go")
	}
}
