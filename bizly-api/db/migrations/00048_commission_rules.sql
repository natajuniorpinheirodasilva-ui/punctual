-- Business plan: a professional may earn a different rate on some services and products. A rule wins over the
-- professional's own rate (memberships) for a service, and over the product's rate for a product.
-- Rules go on counting after a move to a smaller plan (pay never changes by itself); the API then only removes them.

-- +goose Up
CREATE TABLE commission_rules (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id     uuid    NOT NULL REFERENCES companies (id) ON DELETE CASCADE,
    user_id        uuid    NOT NULL,
    service_id     uuid,
    product_id     uuid,
    commission_bps integer NOT NULL CHECK (commission_bps BETWEEN 0 AND 10000),
    CHECK (num_nonnulls(service_id, product_id) = 1),
    UNIQUE (company_id, user_id, service_id),
    UNIQUE (company_id, user_id, product_id),
    FOREIGN KEY (company_id, user_id)    REFERENCES memberships (company_id, user_id) ON DELETE CASCADE,
    FOREIGN KEY (company_id, service_id) REFERENCES services (company_id, id) ON DELETE CASCADE,
    FOREIGN KEY (company_id, product_id) REFERENCES products (company_id, id) ON DELETE CASCADE
);
ALTER TABLE commission_rules ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON commission_rules USING (company_id = app_current_company()) WITH CHECK (company_id = app_current_company());
GRANT SELECT, INSERT, DELETE ON commission_rules TO bizly_app;

-- +goose StatementBegin
CREATE FUNCTION service_commission_bps(company uuid, staff uuid, service uuid) RETURNS integer LANGUAGE sql STABLE AS $$
    SELECT COALESCE(
        (SELECT r.commission_bps FROM commission_rules r
         WHERE r.company_id = company AND r.user_id = staff AND r.service_id = service),
        (SELECT m.commission_bps FROM memberships m WHERE m.company_id = company AND m.user_id = staff),
        0)
$$;

-- same as 00025, with the rate of the service; a completed appointment moved to another service is recomputed
CREATE OR REPLACE FUNCTION set_appointment_commission() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.status <> 'COMPLETED' OR NEW.staff_user_id IS NULL THEN
        NEW.commission_cents := NULL;
    ELSIF TG_OP = 'INSERT'
       OR OLD.status <> 'COMPLETED'
       OR OLD.price_cents <> NEW.price_cents
       OR OLD.commission_base_cents IS DISTINCT FROM NEW.commission_base_cents
       OR OLD.service_id IS DISTINCT FROM NEW.service_id
       OR OLD.staff_user_id IS DISTINCT FROM NEW.staff_user_id THEN
        NEW.commission_cents := round(COALESCE(NEW.commission_base_cents, NEW.price_cents)
            * service_commission_bps(NEW.company_id, NEW.staff_user_id, NEW.service_id) / 10000.0);
    END IF;
    RETURN NEW;
END $$;

-- a sold item whose rate changes corrects the appointment's total
CREATE FUNCTION appointment_items_rate() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    UPDATE appointments
    SET products_commission_cents = products_commission_cents
        + round(NEW.quantity * NEW.unit_price_cents * NEW.commission_bps / 10000.0)::bigint
        - round(OLD.quantity * OLD.unit_price_cents * OLD.commission_bps / 10000.0)::bigint
    WHERE id = NEW.appointment_id;
    RETURN NULL;
END $$;

-- the appointment goes to another professional: items follow the new one's rules. Products where neither of the
-- two has a rule keep the rate of the sale.
CREATE FUNCTION appointment_staff_items() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    UPDATE appointment_items it
    SET commission_bps = COALESCE(
        (SELECT r.commission_bps FROM commission_rules r
         WHERE r.company_id = NEW.company_id AND r.user_id = NEW.staff_user_id AND r.product_id = it.product_id),
        p.commission_bps)
    FROM products p
    WHERE it.appointment_id = NEW.id AND p.id = it.product_id
      AND EXISTS (SELECT 1 FROM commission_rules r
                  WHERE r.company_id = NEW.company_id AND r.product_id = it.product_id
                    AND r.user_id IN (OLD.staff_user_id, NEW.staff_user_id));
    RETURN NULL;
END $$;
-- +goose StatementEnd

GRANT UPDATE (commission_bps) ON appointment_items TO bizly_app;
CREATE TRIGGER trg_appointment_items_rate
    AFTER UPDATE OF commission_bps ON appointment_items
    FOR EACH ROW WHEN (OLD.commission_bps <> NEW.commission_bps) EXECUTE FUNCTION appointment_items_rate();
CREATE TRIGGER trg_appointments_staff_items
    AFTER UPDATE OF staff_user_id ON appointments
    FOR EACH ROW WHEN (OLD.staff_user_id IS DISTINCT FROM NEW.staff_user_id) EXECUTE FUNCTION appointment_staff_items();

UPDATE plans SET features = features || '{commission_rules}'::text[] WHERE id = 'BUSINESS';

-- +goose Down
UPDATE plans SET features = array_remove(features, 'commission_rules') WHERE id = 'BUSINESS';
DROP TRIGGER trg_appointments_staff_items ON appointments;
DROP FUNCTION appointment_staff_items();
DROP TRIGGER trg_appointment_items_rate ON appointment_items;
DROP FUNCTION appointment_items_rate();
REVOKE UPDATE (commission_bps) ON appointment_items FROM bizly_app;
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
DROP FUNCTION service_commission_bps(uuid, uuid, uuid);
DROP TABLE commission_rules;
