package httpapi

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
	"slices"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"

	"bizly-api/internal/auth"
	"bizly-api/internal/database"
)

// Someone who left the team must not get the clients' bookings any more, on the phone or the bell.
// Same setup as TestCleanupInactiveDB.
func TestBookingNoticesSkipRemovedDB(t *testing.T) {
	url := os.Getenv("BIZLY_TEST_DB_URL")
	if url == "" {
		t.Skip("BIZLY_TEST_DB_URL not set")
	}
	ctx := context.Background()
	pool, err := database.Connect(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	s := NewServer(pool, slog.New(slog.NewTextHandler(io.Discard, nil)), "test-secret-0123456789-abcdefghijkl", false, "")

	suffix := time.Now().Format("150405.000000")
	var companyID string
	if err := pool.QueryRow(ctx, "INSERT INTO companies (name, slug) VALUES ('push', $1) RETURNING id", "push-"+suffix).Scan(&companyID); err != nil {
		t.Fatal(err)
	}
	defer func() { _ = s.deleteCompany(ctx, companyID) }()
	ids := map[string]string{}
	for name, role := range map[string]string{"owner": "OWNER", "manager": "ADMIN", "barber": "STAFF", "fired": "ADMIN"} {
		var id string
		if err := pool.QueryRow(ctx, "INSERT INTO users (name, email, password_hash) VALUES ($1, $2, 'x') RETURNING id",
			name, name+"-"+suffix+"@push.test").Scan(&id); err != nil {
			t.Fatal(err)
		}
		ids[name] = id
		if _, err := pool.Exec(ctx, "INSERT INTO memberships (company_id, user_id, role) VALUES ($1, $2, $3)", companyID, id, role); err != nil {
			t.Fatal(err)
		}
		if _, err := pool.Exec(ctx, "INSERT INTO push_subscriptions (company_id, user_id, endpoint, p256dh, auth) VALUES ($1, $2, $3, 'x', 'x')",
			companyID, id, name); err != nil {
			t.Fatal(err)
		}
	}
	devices := func() []string {
		t.Helper()
		targets, err := s.bookingPushTargets(ctx, bookingEvent{companyID: companyID, staffID: ids["barber"]})
		if err != nil {
			t.Fatal(err)
		}
		names := []string{}
		for _, x := range targets {
			names = append(names, x.sub.Endpoint)
		}
		slices.Sort(names)
		return names
	}
	if got := devices(); !slices.Equal(got, []string{"barber", "fired", "manager", "owner"}) {
		t.Fatalf("before: %v", got)
	}

	// people removed before this rule existed still have the device saved
	if _, err := pool.Exec(ctx, "UPDATE memberships SET removed_at = now() WHERE company_id = $1 AND user_id = $2", companyID, ids["fired"]); err != nil {
		t.Fatal(err)
	}
	if got := devices(); !slices.Equal(got, []string{"barber", "manager", "owner"}) {
		t.Fatalf("after leaving: %v", got)
	}
	if err := pgx.BeginFunc(ctx, pool, func(tx pgx.Tx) error {
		return addBookingNotifications(ctx, tx, bookingEvent{kind: eventBooking, companyID: companyID, staffID: ids["barber"], client: "Ana", start: time.Now()})
	}); err != nil {
		t.Fatal(err)
	}
	var bells, fired int
	if err := pool.QueryRow(ctx, "SELECT count(*), count(*) FILTER (WHERE user_id = $2) FROM notifications WHERE company_id = $1",
		companyID, ids["fired"]).Scan(&bells, &fired); err != nil {
		t.Fatal(err)
	}
	if bells != 3 || fired != 0 {
		t.Fatalf("bell: %d notices, %d for who left", bells, fired)
	}

	// removing someone through the API forgets their devices
	body, _ := json.Marshal(map[string]string{})
	r := httptest.NewRequest("DELETE", "/", bytes.NewReader(body))
	r.SetPathValue("id", ids["barber"])
	claims := &auth.Claims{CompanyID: companyID, Role: "OWNER"}
	claims.Subject = ids["owner"]
	rec := httptest.NewRecorder()
	s.handleRemoveMember(rec, r.WithContext(context.WithValue(ctx, claimsKey, claims)))
	if rec.Code != http.StatusNoContent {
		t.Fatalf("remove member: %d %s", rec.Code, rec.Body)
	}
	var left int
	if err := pool.QueryRow(ctx, "SELECT count(*) FROM push_subscriptions WHERE user_id = $1", ids["barber"]).Scan(&left); err != nil {
		t.Fatal(err)
	}
	if left != 0 {
		t.Fatalf("%d devices left after removal", left)
	}
}
