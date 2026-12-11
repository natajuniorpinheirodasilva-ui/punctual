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

// Runs against a real database (app role), e.g. the e2e one:
// BIZLY_TEST_DB_URL=postgres://bizly_app:apppw12345@127.0.0.1:5446/bizly go test ./internal/httpapi -run Cleanup
func TestCleanupInactiveDB(t *testing.T) {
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
	mk := func(name, status string, periodEnd *time.Time) (companyID, userID string) {
		t.Helper()
		if err := pool.QueryRow(ctx, "INSERT INTO companies (name, slug) VALUES ($1, $2) RETURNING id",
			name, "cleanup-"+name+"-"+suffix).Scan(&companyID); err != nil {
			t.Fatal(err)
		}
		if err := pool.QueryRow(ctx, `INSERT INTO users (name, email, password_hash, last_seen_at)
			VALUES ($1, $2, 'x', now()) RETURNING id`, name, name+"-"+suffix+"@cleanup.test").Scan(&userID); err != nil {
			t.Fatal(err)
		}
		if _, err := pool.Exec(ctx, "INSERT INTO memberships (company_id, user_id, role) VALUES ($1, $2, 'OWNER')", companyID, userID); err != nil {
			t.Fatal(err)
		}
		if _, err := pool.Exec(ctx, `INSERT INTO subscriptions (company_id, plan_id, status, trial_ends_at, current_period_end)
			VALUES ($1, 'BUSINESS', $2, now() + interval '14 days', $3)`, companyID, status, periodEnd); err != nil {
			t.Fatal(err)
		}
		return companyID, userID
	}
	exists := func(table, id string) bool {
		var n int
		if err := pool.QueryRow(ctx, "SELECT count(*) FROM "+table+" WHERE id = $1", id).Scan(&n); err != nil {
			t.Fatal(err)
		}
		return n == 1
	}

	farEnd := time.Now().AddDate(1, 0, 0)
	freeCo, freeUser := mk("free", "TRIALING", nil) // trial ends in 14 days: free afterwards
	paidCo, _ := mk("paid", "ACTIVE", &farEnd)
	backCo, backUser := mk("back", "TRIALING", nil)

	day61 := time.Now().Add(61 * 24 * time.Hour)
	s.cleanupInactive(ctx, day61)
	var warned *time.Time
	if err := pool.QueryRow(ctx, "SELECT inactive_warned_at FROM companies WHERE id = $1", freeCo).Scan(&warned); err != nil || warned == nil {
		t.Fatalf("free company not marked: %v %v", warned, err)
	}
	if err := pool.QueryRow(ctx, "SELECT inactive_warned_at FROM companies WHERE id = $1", paidCo).Scan(&warned); err != nil || warned != nil {
		t.Fatalf("paid company marked: %v %v", warned, err)
	}

	// "back" logs in after the mark (in the test's future), "free" does not
	if _, err := pool.Exec(ctx, "UPDATE users SET last_seen_at = $2 WHERE id = $1", backUser, day61.Add(time.Hour)); err != nil {
		t.Fatal(err)
	}

	s.cleanupInactive(ctx, day61.Add(29*24*time.Hour)) // too early
	if !exists("companies", freeCo) {
		t.Fatal("deleted before 30 days")
	}

	s.cleanupInactive(ctx, day61.Add(31*24*time.Hour))
	if exists("companies", freeCo) || exists("users", freeUser) {
		t.Fatal("free company or its owner not deleted")
	}
	if !exists("companies", paidCo) || !exists("companies", backCo) || !exists("users", backUser) {
		t.Fatal("paid or returning company deleted")
	}
	if err := pool.QueryRow(ctx, "SELECT inactive_warned_at FROM companies WHERE id = $1", backCo).Scan(&warned); err != nil || warned != nil {
		t.Fatalf("returning company still marked: %v %v", warned, err)
	}

	for _, id := range []string{paidCo, backCo} {
		_ = s.deleteCompany(ctx, id)
	}
}
