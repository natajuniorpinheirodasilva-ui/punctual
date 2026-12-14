-- +goose Up
-- Moving to a bigger plan in the middle of a paid period: a one-off Asaas payment with the difference for the days
-- left. The plan changes when it is paid (billing.go); until then these columns describe it.
ALTER TABLE subscriptions
    ADD COLUMN upgrade_payment_id  text,
    ADD COLUMN upgrade_plan_id     text REFERENCES plans (id),
    ADD COLUMN upgrade_invoice_url text,
    ADD COLUMN upgrade_due         date,
    ADD COLUMN upgrade_cents       bigint;

-- the webhook finds the company by it
CREATE UNIQUE INDEX subscriptions_upgrade_payment_idx ON subscriptions (upgrade_payment_id)
    WHERE upgrade_payment_id IS NOT NULL;

-- +goose Down
DROP INDEX subscriptions_upgrade_payment_idx;
ALTER TABLE subscriptions
    DROP COLUMN upgrade_cents,
    DROP COLUMN upgrade_due,
    DROP COLUMN upgrade_invoice_url,
    DROP COLUMN upgrade_plan_id,
    DROP COLUMN upgrade_payment_id;
