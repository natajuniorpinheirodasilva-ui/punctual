-- +goose Up
-- Plan payments through Asaas (billing.go). provider_subscription_id is the Asaas subscription in use;
-- billing_plan_id is the plan it charges for, which becomes plan_id once a payment of it is paid.
-- The open_* columns copy the invoice to pay. No CPF/CNPJ here: it goes straight to Asaas.
ALTER TABLE subscriptions
    ADD COLUMN billing_plan_id     text REFERENCES plans (id),
    ADD COLUMN billing_canceled_at timestamptz,
    ADD COLUMN open_invoice_url    text,
    ADD COLUMN open_invoice_due    date,
    ADD COLUMN open_invoice_cents  bigint;

-- the webhook finds the company by it
CREATE UNIQUE INDEX subscriptions_provider_subscription_idx ON subscriptions (provider_subscription_id)
    WHERE provider_subscription_id IS NOT NULL;

-- +goose Down
DROP INDEX subscriptions_provider_subscription_idx;
ALTER TABLE subscriptions
    DROP COLUMN open_invoice_cents,
    DROP COLUMN open_invoice_due,
    DROP COLUMN open_invoice_url,
    DROP COLUMN billing_canceled_at,
    DROP COLUMN billing_plan_id;
