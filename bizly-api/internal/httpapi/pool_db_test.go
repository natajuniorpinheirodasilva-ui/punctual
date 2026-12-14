package httpapi

import (
	"context"
	"io"
	"log/slog"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"bizly-api/internal/database"
)

// The booking quota runs inside the booking's transaction, so it must not take a second connection: with the pool
// full of bookings doing that, every request waits forever. One connection in the pool makes it certain.
// Same setup as TestCleanupInactiveDB.
func TestBookingQuotaOneConnectionDB(t *testing.T) {
	url := os.Getenv("BIZLY_TEST_DB_URL")
	if url == "" {
		t.Skip("BIZLY_TEST_DB_URL not set")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	cfg, err := pgxpool.ParseConfig(url)
	if err != nil {
		t.Fatal(err)
	}
	cfg.MaxConns = 1
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	s := NewServer(pool, slog.New(slog.NewTextHandler(io.Discard, nil)), "test-secret-0123456789-abcdefghijkl", false, "")

	var companyID string
	if err := pool.QueryRow(ctx, "INSERT INTO companies (name, slug) VALUES ('Pool', $1) RETURNING id",
		"pool-"+time.Now().Format("150405.000000")).Scan(&companyID); err != nil {
		t.Fatal(err)
	}
	defer func() { _ = s.deleteCompany(context.Background(), companyID) }()
	if _, err := pool.Exec(ctx, `INSERT INTO subscriptions (company_id, plan_id, status, trial_ends_at)
		VALUES ($1, 'TEAM', 'TRIALING', now() - interval '1 day')`, companyID); err != nil { // trial over: also reads the free plan
		t.Fatal(err)
	}

	err = database.WithTenant(ctx, pool, companyID, func(tx pgx.Tx) error {
		return s.checkBookingQuota(ctx, tx, companyID)
	})
	if err != nil {
		t.Fatalf("quota check with a single connection: %v", err)
	}
}
