package httpapi

import (
	"context"
	"io"
	"log/slog"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

func TestTrialNoticeFor(t *testing.T) {
	loc := billingLocation
	ends := time.Date(2027, 1, 20, 14, 0, 0, 0, loc)
	at := func(day, hour int) time.Time { return time.Date(2027, 1, day, hour, 0, 0, 0, loc) }
	tests := []struct {
		name       string
		now        time.Time
		days, left int
	}{
		{"8 days before", at(12, 10), 0, 8},
		{"7 days before", at(13, 10), 7, 7},
		{"still the first notice", at(18, 10), 7, 2},
		{"the day before", at(19, 9), 1, 1},
		{"the last day", at(20, 10), 1, 0},
		{"too early in the day", at(13, 8), 0, 0},
		{"night", at(13, 20), 0, 0},
		{"over", at(20, 15), 0, 0},
	}
	for _, tt := range tests {
		// the server runs in UTC
		if got, left := trialNoticeFor(ends.UTC(), tt.now.UTC(), loc); got.Days != tt.days || left != tt.left {
			t.Errorf("%s: days %d left %d, want %d %d", tt.name, got.Days, left, tt.days, tt.left)
		}
	}
}

// Each notice goes once, to the owner only, and never to who already paid. Same setup as TestCleanupInactiveDB.
func TestTrialNoticesDB(t *testing.T) {
	url := os.Getenv("BIZLY_TEST_DB_URL")
	if url == "" {
		t.Skip("BIZLY_TEST_DB_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	s := NewServer(pool, slog.New(slog.NewTextHandler(io.Discard, nil)), "test-secret-0123456789-abcdefghijkl", false, "")

	suffix := time.Now().Format("150405.000000")
	ends := time.Date(2035, 1, 20, 14, 0, 0, 0, billingLocation) // far from the trials of other tests
	mk := func(name, status string) string {
		t.Helper()
		var id string
		if err := pool.QueryRow(ctx, "INSERT INTO companies (name, slug, timezone) VALUES ($1, $2, 'America/Sao_Paulo') RETURNING id",
			name, "trial-"+name+"-"+suffix).Scan(&id); err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() {
			if p, err := pgxpool.New(ctx, url); err == nil {
				_ = NewServer(p, s.logger, "x", false, "").deleteCompany(ctx, id)
				p.Close()
			}
		})
		for _, role := range []string{"OWNER", "ADMIN", "STAFF"} {
			if _, err := pool.Exec(ctx, `WITH u AS (INSERT INTO users (name, email, password_hash) VALUES ($2, lower($3), 'x') RETURNING id)
				INSERT INTO memberships (company_id, user_id, role) SELECT $1, id, $4::member_role FROM u`,
				id, name, "trial-"+name+"-"+suffix+"-"+role[:2]+"@trial.test", role); err != nil {
				t.Fatal(err)
			}
		}
		if _, err := pool.Exec(ctx, "INSERT INTO subscriptions (company_id, plan_id, status, trial_ends_at) VALUES ($1, 'TEAM', $2, $3)",
			id, status, ends); err != nil {
			t.Fatal(err)
		}
		return id
	}
	count := func(id string) (total, owners int) {
		t.Helper()
		if err := pool.QueryRow(ctx, `SELECT count(*), count(*) FILTER (WHERE m.role = 'OWNER') FROM notifications n
			JOIN memberships m ON m.user_id = n.user_id AND m.company_id = n.company_id
			WHERE n.company_id = $1 AND n.kind = 'trial'`, id).Scan(&total, &owners); err != nil {
			t.Fatal(err)
		}
		return total, owners
	}

	trial, paid := mk("Teste", "TRIALING"), mk("Pago", "ACTIVE")
	for _, step := range []struct{ day, want int }{{10, 0}, {13, 1}, {13, 1}, {15, 1}, {19, 2}, {20, 2}, {21, 2}} {
		s.sendTrialNotices(ctx, time.Date(2035, 1, step.day, 10, 0, 0, 0, billingLocation))
		if total, owners := count(trial); total != step.want || owners != step.want {
			t.Fatalf("January %d: %d notices (%d to the owner), want %d", step.day, total, owners, step.want)
		}
	}
	if total, _ := count(paid); total != 0 {
		t.Fatalf("a company that already pays got %d notices", total)
	}
}
