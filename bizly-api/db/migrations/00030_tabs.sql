-- Tab (comanda): products sold during an appointment (pomade, beer...). Simple stock per product (NULL = not
-- tracked) and a commission rate per product for whoever did the appointment.
-- Each item keeps the name, price and rate of the moment it was sold. The appointment keeps the totals
-- (products_cents, products_commission_cents), so finance and commissions add them like the service price:
-- they count only once the appointment is completed.
-- Removing an item, deleting the appointment, or cancelling it / marking a no-show returns the stock.

-- +goose Up
CREATE TABLE products (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id     uuid    NOT NULL REFERENCES companies (id) ON DELETE CASCADE,
    name           text    NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
    price_cents    bigint  NOT NULL CHECK (price_cents BETWEEN 0 AND 100000000),
    stock          integer CHECK (stock BETWEEN 0 AND 100000),
    commission_bps integer NOT NULL DEFAULT 0 CHECK (commission_bps BETWEEN 0 AND 10000),
    is_active      boolean NOT NULL DEFAULT true,
    created_at     timestamptz NOT NULL DEFAULT now(),
    updated_at     timestamptz NOT NULL DEFAULT now(),
    UNIQUE (company_id, id)
);

ALTER TABLE products ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON products USING (company_id = app_current_company()) WITH CHECK (company_id = app_current_company());
GRANT SELECT, INSERT, UPDATE ON products TO bizly_app;

ALTER TABLE appointments
    ADD CONSTRAINT appointments_company_id_id_key UNIQUE (company_id, id),
    ADD COLUMN products_cents bigint NOT NULL DEFAULT 0 CHECK (products_cents >= 0),
    ADD COLUMN products_commission_cents bigint NOT NULL DEFAULT 0 CHECK (products_commission_cents >= 0);

CREATE TABLE appointment_items (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id       uuid    NOT NULL REFERENCES companies (id) ON DELETE CASCADE,
    appointment_id   uuid    NOT NULL,
    product_id       uuid    NOT NULL,
    name             text    NOT NULL,
    quantity         integer NOT NULL CHECK (quantity BETWEEN 1 AND 99),
    unit_price_cents bigint  NOT NULL CHECK (unit_price_cents >= 0),
    commission_bps   integer NOT NULL CHECK (commission_bps BETWEEN 0 AND 10000),
    created_by       uuid REFERENCES users (id) ON DELETE SET NULL,
    created_at       timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (company_id, appointment_id) REFERENCES appointments (company_id, id) ON DELETE CASCADE,
    FOREIGN KEY (company_id, product_id)     REFERENCES products (company_id, id)
);
CREATE INDEX idx_appointment_items_appointment ON appointment_items (appointment_id);
CREATE INDEX idx_appointment_items_product ON appointment_items (product_id);

ALTER TABLE appointment_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON appointment_items USING (company_id = app_current_company()) WITH CHECK (company_id = app_current_company());
GRANT SELECT, INSERT, DELETE ON appointment_items TO bizly_app;

-- keeps the appointment's totals in step with its items; a removed item returns its stock
-- +goose StatementBegin
CREATE FUNCTION appointment_items_sync() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    it appointment_items;
    sign integer;
BEGIN
    IF TG_OP = 'INSERT' THEN
        it := NEW; sign := 1;
    ELSE
        it := OLD; sign := -1;
        UPDATE products SET stock = stock + it.quantity, updated_at = now()
        WHERE id = it.product_id AND stock IS NOT NULL;
    END IF;
    -- no-op when the appointment itself is being deleted (cascade)
    UPDATE appointments
    SET products_cents = products_cents + sign * it.quantity * it.unit_price_cents,
        products_commission_cents = products_commission_cents
            + sign * round(it.quantity * it.unit_price_cents * it.commission_bps / 10000.0)::bigint
    WHERE id = it.appointment_id;
    RETURN NULL;
END $$;
-- +goose StatementEnd

CREATE TRIGGER trg_appointment_items_sync
    AFTER INSERT OR DELETE ON appointment_items
    FOR EACH ROW EXECUTE FUNCTION appointment_items_sync();

-- a cancelled or no-show appointment sold nothing: drop its items (the trigger above returns the stock)
-- +goose StatementBegin
CREATE FUNCTION appointment_drop_items() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    DELETE FROM appointment_items WHERE appointment_id = NEW.id;
    RETURN NULL;
END $$;
-- +goose StatementEnd

CREATE TRIGGER trg_appointments_drop_items
    AFTER UPDATE OF status ON appointments
    FOR EACH ROW WHEN (NEW.status IN ('CANCELLED', 'NO_SHOW') AND OLD.status NOT IN ('CANCELLED', 'NO_SHOW'))
    EXECUTE FUNCTION appointment_drop_items();

UPDATE plans SET features = features || '{tabs}'::text[] WHERE id IN ('SOLO', 'TEAM', 'BUSINESS');

-- +goose Down
UPDATE plans SET features = array_remove(features, 'tabs') WHERE id IN ('SOLO', 'TEAM', 'BUSINESS');
DROP TRIGGER trg_appointments_drop_items ON appointments;
DROP FUNCTION appointment_drop_items();
DROP TABLE appointment_items;
DROP FUNCTION appointment_items_sync();
ALTER TABLE appointments
    DROP COLUMN products_commission_cents,
    DROP COLUMN products_cents,
    DROP CONSTRAINT appointments_company_id_id_key;
DROP TABLE products;
