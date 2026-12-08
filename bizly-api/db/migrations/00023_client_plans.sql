-- Client plans: the business sells a monthly plan to its own clients (e.g. R$ 120/month, up to 4 haircuts).
-- No money goes through us: the owner marks each month as paid, which records an income transaction.
-- A plan's month runs from the subscription's start day (started 10/03 -> 10/03 to 09/04).
-- Appointments covered by a plan point to the subscription and cost 0 (the monthly fee is the revenue).

-- +goose Up
CREATE TABLE client_plans (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id    uuid    NOT NULL REFERENCES companies (id) ON DELETE CASCADE,
    name          text    NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
    price_cents   bigint  NOT NULL CHECK (price_cents > 0),
    uses_per_month integer NOT NULL CHECK (uses_per_month BETWEEN 1 AND 60),
    is_active     boolean NOT NULL DEFAULT true,
    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now(),
    UNIQUE (company_id, id)
);

-- which services a plan covers
CREATE TABLE client_plan_services (
    company_id uuid NOT NULL REFERENCES companies (id) ON DELETE CASCADE,
    plan_id    uuid NOT NULL,
    service_id uuid NOT NULL,
    PRIMARY KEY (plan_id, service_id),
    FOREIGN KEY (company_id, plan_id)    REFERENCES client_plans (company_id, id) ON DELETE CASCADE,
    FOREIGN KEY (company_id, service_id) REFERENCES services (company_id, id) ON DELETE CASCADE
);

CREATE TABLE client_subscriptions (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id  uuid NOT NULL REFERENCES companies (id) ON DELETE CASCADE,
    customer_id uuid NOT NULL,
    plan_id     uuid NOT NULL,
    started_on  date NOT NULL,
    canceled_at timestamptz,
    created_at  timestamptz NOT NULL DEFAULT now(),
    UNIQUE (company_id, id),
    FOREIGN KEY (company_id, customer_id) REFERENCES customers (company_id, id) ON DELETE CASCADE,
    FOREIGN KEY (company_id, plan_id)     REFERENCES client_plans (company_id, id)
);
-- one running plan per client
CREATE UNIQUE INDEX client_subscriptions_active_idx ON client_subscriptions (customer_id) WHERE canceled_at IS NULL;

-- a month marked as paid; deleting its income transaction in the finance screen makes it unpaid again
CREATE TABLE client_plan_payments (
    company_id      uuid NOT NULL REFERENCES companies (id) ON DELETE CASCADE,
    subscription_id uuid NOT NULL,
    month_start     date NOT NULL,
    transaction_id  uuid NOT NULL REFERENCES transactions (id) ON DELETE CASCADE,
    created_at      timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (subscription_id, month_start),
    FOREIGN KEY (company_id, subscription_id) REFERENCES client_subscriptions (company_id, id) ON DELETE CASCADE
);

ALTER TABLE appointments ADD COLUMN client_subscription_id uuid;
ALTER TABLE appointments ADD CONSTRAINT appointments_client_subscription_fk
    FOREIGN KEY (company_id, client_subscription_id) REFERENCES client_subscriptions (company_id, id)
    ON DELETE SET NULL (client_subscription_id);
CREATE INDEX appointments_client_subscription_idx ON appointments (client_subscription_id) WHERE client_subscription_id IS NOT NULL;

CREATE TRIGGER trg_client_plans_updated BEFORE UPDATE ON client_plans FOR EACH ROW EXECUTE FUNCTION set_updated_at();

ALTER TABLE client_plans         ENABLE ROW LEVEL SECURITY;
ALTER TABLE client_plan_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE client_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE client_plan_payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON client_plans         USING (company_id = app_current_company()) WITH CHECK (company_id = app_current_company());
CREATE POLICY tenant_isolation ON client_plan_services USING (company_id = app_current_company()) WITH CHECK (company_id = app_current_company());
CREATE POLICY tenant_isolation ON client_subscriptions USING (company_id = app_current_company()) WITH CHECK (company_id = app_current_company());
CREATE POLICY tenant_isolation ON client_plan_payments USING (company_id = app_current_company()) WITH CHECK (company_id = app_current_company());
GRANT SELECT, INSERT, UPDATE, DELETE ON client_plans, client_plan_services, client_subscriptions, client_plan_payments TO bizly_app;

-- +goose Down
ALTER TABLE appointments DROP CONSTRAINT appointments_client_subscription_fk;
ALTER TABLE appointments DROP COLUMN client_subscription_id;
DROP TABLE client_plan_payments;
DROP TABLE client_subscriptions;
DROP TABLE client_plan_services;
DROP TABLE client_plans;
