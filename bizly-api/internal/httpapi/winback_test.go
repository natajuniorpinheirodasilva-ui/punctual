package httpapi

import "testing"

func TestWinbackDue(t *testing.T) {
	tests := []struct {
		name      string
		visits    int
		gap       float64
		daysSince int
		want      bool
	}{
		{"every 15 days, 23 days ago", 6, 15, 23, true},
		{"every 15 days, 20 days ago: too soon", 6, 15, 20, false},
		{"monthly, 40 days ago: not yet", 4, 30, 40, false},
		{"monthly, 45 days ago", 4, 30, 45, true},
		{"one visit, 44 days ago", 1, 0, 44, false},
		{"one visit, 45 days ago", 1, 0, 45, true},
		{"weekly, 14 days ago: under the minimum", 10, 7, 14, false},
		{"every 6 months: capped at 90 days", 3, 180, 135, true},
		{"over a year: gone", 5, 20, 400, false},
		{"weekly, exactly 21 days: the minimum counts", 10, 7, 21, true},
		{"every 2 days: clamped to 7, still needs 21", 8, 2, 20, false},
		{"every 2 days, 21 days ago", 8, 2, 21, true},
		{"every 6 months, 134 days: under 90*1.5", 3, 180, 134, false},
		{"two visits 60 days apart, 89 days ago", 2, 60, 89, false},
		{"two visits 60 days apart, 90 days ago", 2, 60, 90, true},
		{"exactly a year ago: still listed", 5, 20, 365, true},
		{"a year and a day: gone", 5, 20, 366, false},
		{"one visit today: nothing", 1, 0, 0, false},
	}
	for _, tt := range tests {
		if got := winbackDue(tt.visits, tt.gap, tt.daysSince); got != tt.want {
			t.Errorf("%s: got %v", tt.name, got)
		}
	}
}
