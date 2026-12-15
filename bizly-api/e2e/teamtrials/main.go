// Command teamtrials makes every sign-up of the throwaway audit database (port 5446) start with a Team trial, so the
// scripts can use invitations, stock and client plans without paying. Real accounts start on Free: companies named
// "Conta nova..." stay as the API made them (paid_access.py checks those). Tests only; run_all.py calls it.
//
//	go run ./e2e/teamtrials
package main

import (
	"context"
	"fmt"
	"net/url"

	"github.com/jackc/pgx/v5"
)

const trigger = `
CREATE OR REPLACE FUNCTION e2e_team_trial() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.status = 'FREE' AND NOT EXISTS (SELECT 1 FROM companies WHERE id = NEW.company_id AND name LIKE 'Conta nova%') THEN
        NEW.plan_id := 'TEAM';
        NEW.status := 'TRIALING';
        NEW.trial_ends_at := now() + interval '30 days';
    END IF;
    RETURN NEW;
END $$;
CREATE OR REPLACE TRIGGER e2e_team_trial BEFORE INSERT ON subscriptions FOR EACH ROW EXECUTE FUNCTION e2e_team_trial();`

func main() {
	u := url.URL{Scheme: "postgres", User: url.UserPassword("bizly_owner", "ownerpw123"), Host: "127.0.0.1:5446",
		Path: "bizly", RawQuery: "sslmode=disable"}
	ctx := context.Background()
	c, err := pgx.Connect(ctx, u.String())
	if err != nil {
		panic(err)
	}
	defer c.Close(ctx)
	if _, err := c.Exec(ctx, trigger); err != nil {
		panic(err)
	}
	fmt.Println("sign-ups start with a Team trial")
}
