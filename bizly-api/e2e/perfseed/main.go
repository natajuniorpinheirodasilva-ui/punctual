// Command perfseed fills one company of the throwaway audit database (port 5446) with a big business's
// history: 5,000 clients and two years of appointments spread over every member, plus entries and products.
// Tests only: it connects as the table owner (no RLS). Used by e2e/perf.py, which creates the company first.
//
//	go run ./e2e/perfseed -company <id>
package main

import (
	"context"
	"flag"
	"fmt"
	"net/url"
	"os"
	"time"

	"github.com/jackc/pgx/v5"
)

func main() {
	company := flag.String("company", "", "company id")
	clients := flag.Int("clients", 5000, "clients to create")
	perDay := flag.Int("per-day", 8, "appointments per member per day")
	flag.Parse()
	if *company == "" {
		fmt.Fprintln(os.Stderr, "-company is required")
		os.Exit(2)
	}
	u := url.URL{Scheme: "postgres", User: url.UserPassword("bizly_owner", "ownerpw123"), Host: "127.0.0.1:5446",
		Path: "bizly", RawQuery: "sslmode=disable"}
	ctx := context.Background()
	c, err := pgx.Connect(ctx, u.String())
	if err != nil {
		panic(err)
	}
	defer c.Close(ctx)

	steps := []struct{ name, sql string }{
		{"clients", `
			INSERT INTO customers (company_id, name, email, phone, created_at)
			SELECT $1, 'Cliente ' || g, 'cliente' || g || '@perf.test', '119' || lpad(g::text, 8, '0'),
			       now() - (random() * interval '730 days')
			FROM generate_series(1, $2) g`},
		// every member, every day from 21 months ago to 3 months ahead, $3 per day from 09:00 every 45 min
		{"appointments", `
			WITH m AS (SELECT user_id FROM memberships WHERE company_id = $1 AND removed_at IS NULL),
			     s AS (SELECT array_agg(id) ids, array_agg(price_cents) prices, array_agg(duration_min) durs
			           FROM services WHERE company_id = $1),
			     c AS (SELECT array_agg(id) ids, array_agg(name) names FROM customers WHERE company_id = $1),
			     slots AS (
			         SELECT m.user_id, d::date AS day, k,
			                1 + floor(random() * 5)::int AS si, 1 + floor(random() * $2)::int AS ci
			         FROM m, generate_series(current_date - 640, current_date + 90, interval '1 day') d,
			              generate_series(0, $3 - 1) k
			         WHERE extract(dow FROM d) <> 0)
			INSERT INTO appointments (company_id, customer_id, client_name, service_id, staff_user_id,
			                          starts_at, ends_at, status, price_cents, source, created_at)
			SELECT $1, c.ids[sl.ci], c.names[sl.ci], s.ids[sl.si], sl.user_id,
			       (sl.day + time '09:00' + sl.k * interval '45 minutes') AT TIME ZONE 'America/Sao_Paulo',
			       (sl.day + time '09:00' + sl.k * interval '45 minutes' + s.durs[sl.si] * interval '1 minute') AT TIME ZONE 'America/Sao_Paulo',
			       (CASE WHEN sl.day >= current_date THEN 'SCHEDULED'
			             WHEN random() < 0.08 THEN 'CANCELLED' WHEN random() < 0.05 THEN 'NO_SHOW'
			             ELSE 'COMPLETED' END)::appointment_status,
			       -- online bookings only in past months: this month's would use up the page's quota
			       s.prices[sl.si], CASE WHEN random() < 0.3 AND sl.day < date_trunc('month', current_date) THEN 'ONLINE' ELSE 'STAFF' END,
			       -- booked a few days before (the online quota counts by creation date)
			       LEAST(now(), (sl.day - (1 + floor(random() * 10))::int)::timestamp AT TIME ZONE 'America/Sao_Paulo')
			FROM slots sl, s, c`},
		{"entries", `
			INSERT INTO transactions (company_id, type, category, description, amount_cents, occurred_on)
			SELECT $1, 'EXPENSE', 'OTHER', 'Despesa ' || g, 1000 + floor(random() * 50000)::int, current_date - (g % 640)
			FROM generate_series(1, 3000) g`},
		{"analyze", `ANALYZE`},
	}
	for _, st := range steps {
		start := time.Now()
		var args []any
		switch st.name {
		case "clients":
			args = []any{*company, *clients}
		case "appointments":
			args = []any{*company, *clients, *perDay}
		case "entries":
			args = []any{*company}
		}
		tag, err := c.Exec(ctx, st.sql, args...)
		if err != nil {
			panic(fmt.Errorf("%s: %w", st.name, err))
		}
		fmt.Printf("%-13s %8d rows  %v\n", st.name, tag.RowsAffected(), time.Since(start).Round(time.Millisecond))
	}
}
