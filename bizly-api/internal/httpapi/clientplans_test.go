package httpapi

import (
	"testing"
	"time"
)

func day(s string) time.Time {
	d, err := time.Parse(dateLayout, s)
	if err != nil {
		panic(err)
	}
	return d
}

func TestPlanMonth(t *testing.T) {
	tests := []struct {
		started, on, from, to string
	}{
		{"2026-03-10", "2026-03-10", "2026-03-10", "2026-04-10"}, // first day
		{"2026-03-10", "2026-04-09", "2026-03-10", "2026-04-10"}, // last day of the first month
		{"2026-03-10", "2026-04-10", "2026-04-10", "2026-05-10"}, // renews on the same day
		{"2026-03-10", "2026-03-01", "2026-03-10", "2026-04-10"}, // before the start: first month
		{"2026-11-20", "2027-01-05", "2026-12-20", "2027-01-20"}, // across the new year
		{"2026-01-31", "2026-02-28", "2026-02-28", "2026-03-31"}, // short month: renews on its last day
		{"2026-01-31", "2026-02-27", "2026-01-31", "2026-02-28"},
		{"2026-01-31", "2026-03-31", "2026-03-31", "2026-04-30"}, // back to day 31 when the month has it
		{"2028-01-30", "2028-02-29", "2028-02-29", "2028-03-30"}, // leap year
	}
	for _, tt := range tests {
		from, to := planMonth(day(tt.started), day(tt.on))
		if from.Format(dateLayout) != tt.from || to.Format(dateLayout) != tt.to {
			t.Errorf("planMonth(%s, %s) = %s..%s, want %s..%s", tt.started, tt.on,
				from.Format(dateLayout), to.Format(dateLayout), tt.from, tt.to)
		}
	}
}

func TestPlanPeriod(t *testing.T) {
	tests := []struct {
		period, started, on, from, to string
	}{
		{periodWeek, "2026-03-10", "2026-03-10", "2026-03-10", "2026-03-17"},
		{periodWeek, "2026-03-10", "2026-03-16", "2026-03-10", "2026-03-17"},
		{periodWeek, "2026-03-10", "2026-03-17", "2026-03-17", "2026-03-24"},
		{periodWeek, "2026-03-10", "2026-03-01", "2026-03-10", "2026-03-17"}, // before the start
		{periodWeek, "2026-12-28", "2027-01-05", "2027-01-04", "2027-01-11"},
		{periodFortnight, "2026-03-10", "2026-03-23", "2026-03-10", "2026-03-24"},
		{periodFortnight, "2026-03-10", "2026-03-24", "2026-03-24", "2026-04-07"},
		{periodMonth, "2026-01-31", "2026-02-28", "2026-02-28", "2026-03-31"},
	}
	for _, tt := range tests {
		from, to := planPeriod(tt.period, day(tt.started), day(tt.on))
		if from.Format(dateLayout) != tt.from || to.Format(dateLayout) != tt.to {
			t.Errorf("planPeriod(%s, %s, %s) = %s..%s, want %s..%s", tt.period, tt.started, tt.on,
				from.Format(dateLayout), to.Format(dateLayout), tt.from, tt.to)
		}
	}
}

func TestCalendarWeek(t *testing.T) {
	// 2026-03-10 is a Tuesday; 2026-03-15 a Sunday; 2026-03-16 a Monday
	for on, want := range map[string]string{"2026-03-10": "2026-03-09", "2026-03-15": "2026-03-09", "2026-03-16": "2026-03-16"} {
		from, to := calendarWeek(day(on))
		if from.Format(dateLayout) != want || to.Sub(from) != 7*24*time.Hour {
			t.Errorf("calendarWeek(%s) = %s..%s", on, from.Format(dateLayout), to.Format(dateLayout))
		}
	}
}

func TestCommissionBase(t *testing.T) {
	var none *planCover
	if none.commissionBase(5000) != nil || none.id() != nil {
		t.Error("no plan: commission must follow the price")
	}
	if b := (&planCover{}).commissionBase(5000); b == nil || *b != 0 {
		t.Error("plan without commission: base must be 0")
	}
	if b := (&planCover{Commission: true}).commissionBase(5000); b == nil || *b != 5000 {
		t.Error("plan with commission: base must be the service price")
	}
}

func TestPlanMonthIgnoresClock(t *testing.T) {
	loc, err := time.LoadLocation("America/Sao_Paulo")
	if err != nil {
		t.Skip("no tz data")
	}
	// 23:30 in São Paulo is already the next day in UTC; the plan month follows the local day
	on := time.Date(2026, 4, 9, 23, 30, 0, 0, loc)
	from, _ := planMonth(day("2026-03-10"), civil(on))
	if got := from.Format(dateLayout); got != "2026-03-10" {
		t.Errorf("got %s, want 2026-03-10", got)
	}
}

func TestClientPlanInputValidate(t *testing.T) {
	n := func(v int) *int { return &v }
	ok := clientPlanInput{Name: "Plano corte", Price: 120, ServiceIDs: []string{"a"},
		clientPlanOptions: clientPlanOptions{Uses: n(4)}}
	ok.normalize()
	if err := ok.validate(); err != nil || ok.Period != periodMonth {
		t.Fatalf("valid input refused: %v (period %q)", err, ok.Period)
	}
	unlimited := clientPlanInput{Name: "x", Price: 1, ServiceIDs: []string{"a"},
		clientPlanOptions: clientPlanOptions{Period: periodWeek, MaxPerWeek: n(1)}}
	if err := unlimited.validate(); err != nil {
		t.Fatalf("unlimited plan refused: %v", err)
	}
	opts := func(o clientPlanOptions) clientPlanInput {
		if o.Period == "" {
			o.Period = periodMonth
		}
		return clientPlanInput{Name: "x", Price: 1, ServiceIDs: []string{"a"}, clientPlanOptions: o}
	}
	bad := map[string]clientPlanInput{
		"no name":     {Price: 120, ServiceIDs: []string{"a"}, clientPlanOptions: clientPlanOptions{Period: periodMonth}},
		"free":        {Name: "x", ServiceIDs: []string{"a"}, clientPlanOptions: clientPlanOptions{Period: periodMonth}},
		"zero uses":   opts(clientPlanOptions{Uses: n(0)}),
		"too many":    opts(clientPlanOptions{Uses: n(61)}),
		"no services": {Name: "x", Price: 1, clientPlanOptions: clientPlanOptions{Period: periodMonth}},
		"bad period":  opts(clientPlanOptions{Period: "YEAR"}),
		"week cap 0":  opts(clientPlanOptions{MaxPerWeek: n(0)}),
		"week cap 8":  opts(clientPlanOptions{MaxPerWeek: n(8)}),
	}
	for name, in := range bad {
		if in.validate() == nil {
			t.Errorf("%s: accepted", name)
		}
	}

	dup := clientPlanInput{ServiceIDs: []string{" a ", "a", "", "b"}}
	dup.normalize()
	if len(dup.ServiceIDs) != 2 {
		t.Errorf("normalize kept %v", dup.ServiceIDs)
	}
}

func TestPlanLinkToken(t *testing.T) {
	s := &Server{jwtSecret: "test-secret-0123456789abcdef0123456789abcdef"}
	sub := "6a1dc795-f738-40eb-afca-6e3c0d345500"
	tok := s.planLinkToken(sub, 3)
	id, v, ok := s.parsePlanLinkToken(tok)
	if !ok || id != sub || v != 3 {
		t.Fatalf("round trip: %v %s %d", ok, id, v)
	}
	// one changed character breaks the signature
	b := []byte(tok)
	b[5] ^= 1
	if _, _, ok := s.parsePlanLinkToken(string(b)); ok {
		t.Error("tampered token accepted")
	}
	// another secret, or an appointment link, is not a plan link
	other := &Server{jwtSecret: "another-secret-0123456789abcdef0123456789"}
	if _, _, ok := other.parsePlanLinkToken(tok); ok {
		t.Error("token accepted with another secret")
	}
	if _, _, ok := s.parsePlanLinkToken(s.manageToken(sub, sub)); ok {
		t.Error("appointment token accepted as a plan link")
	}
	if _, _, ok := s.parsePlanLinkToken(""); ok {
		t.Error("empty token accepted")
	}
}
