-- Plan options, each with a default that keeps the old behavior:
--   period: WEEK, FORTNIGHT or MONTH (default); the use limit and the payment are per period, counted from
--           the subscription's start day. client_plan_payments.month_start now holds the period's start.
--   uses_per_period: NULL = unlimited.
--   max_per_week: at most N covered appointments per calendar week (Mon-Sun); NULL = no cap.
--   commission_on_plan: the professional earns commission on covered appointments, computed on the
--           service's normal price (appointments.commission_base_cents); off by default.
--   no_show_counts: a no-show uses a plan use (default true).

-- +goose Up
ALTER TABLE client_plans RENAME COLUMN uses_per_month TO uses_per_period;
ALTER TABLE client_plans ALTER COLUMN uses_per_period DROP NOT NULL;
ALTER TABLE client_plans
    ADD COLUMN period text NOT NULL DEFAULT 'MONTH' CHECK (period IN ('WEEK', 'FORTNIGHT', 'MONTH')),
    ADD COLUMN max_per_week integer CHECK (max_per_week BETWEEN 1 AND 7),
    ADD COLUMN commission_on_plan boolean NOT NULL DEFAULT false,
    ADD COLUMN no_show_counts boolean NOT NULL DEFAULT true;

-- what the commission is computed on when it isn't price_cents (a plan appointment costs 0)
ALTER TABLE appointments ADD COLUMN commission_base_cents bigint CHECK (commission_base_cents >= 0);

-- +goose StatementBegin
CREATE OR REPLACE FUNCTION set_appointment_commission() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.status <> 'COMPLETED' OR NEW.staff_user_id IS NULL THEN
        NEW.commission_cents := NULL;
    ELSIF TG_OP = 'INSERT'
       OR OLD.status <> 'COMPLETED'
       OR OLD.price_cents <> NEW.price_cents
       OR OLD.commission_base_cents IS DISTINCT FROM NEW.commission_base_cents
       OR OLD.staff_user_id IS DISTINCT FROM NEW.staff_user_id THEN
        NEW.commission_cents := COALESCE((
            SELECT round(COALESCE(NEW.commission_base_cents, NEW.price_cents) * m.commission_bps / 10000.0)
            FROM memberships m
            WHERE m.company_id = NEW.company_id AND m.user_id = NEW.staff_user_id), 0);
    END IF;
    RETURN NEW;
END $$;
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
CREATE OR REPLACE FUNCTION set_appointment_commission() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.status <> 'COMPLETED' OR NEW.staff_user_id IS NULL THEN
        NEW.commission_cents := NULL;
    ELSIF TG_OP = 'INSERT'
       OR OLD.status <> 'COMPLETED'
       OR OLD.price_cents <> NEW.price_cents
       OR OLD.staff_user_id IS DISTINCT FROM NEW.staff_user_id THEN
        NEW.commission_cents := COALESCE((
            SELECT round(NEW.price_cents * m.commission_bps / 10000.0)
            FROM memberships m
            WHERE m.company_id = NEW.company_id AND m.user_id = NEW.staff_user_id), 0);
    END IF;
    RETURN NEW;
END $$;
-- +goose StatementEnd
ALTER TABLE appointments DROP COLUMN commission_base_cents;
ALTER TABLE client_plans DROP COLUMN no_show_counts, DROP COLUMN commission_on_plan,
    DROP COLUMN max_per_week, DROP COLUMN period;
UPDATE client_plans SET uses_per_period = 60 WHERE uses_per_period IS NULL;
ALTER TABLE client_plans ALTER COLUMN uses_per_period SET NOT NULL;
ALTER TABLE client_plans RENAME COLUMN uses_per_period TO uses_per_month;
