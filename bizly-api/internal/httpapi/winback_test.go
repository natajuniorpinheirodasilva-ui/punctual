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
	}
	for _, tt := range tests {
		if got := winbackDue(tt.visits, tt.gap, tt.daysSince); got != tt.want {
			t.Errorf("%s: got %v", tt.name, got)
		}
	}
}
