-- Cancelling or marking a no-show no longer deletes the tab: the items stay (money only counts COMPLETED
-- appointments) and only the stock comes back. Reopening takes the stock again, never below zero.
-- Removing an item returns stock only while the appointment is active (a cancelled one already returned it).

-- +goose Up
DROP TRIGGER trg_appointments_drop_items ON appointments;
DROP FUNCTION appointment_drop_items();

-- +goose StatementBegin
CREATE OR REPLACE FUNCTION appointment_items_sync() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    it appointment_items;
    sign integer;
BEGIN
    IF TG_OP = 'INSERT' THEN
        it := NEW; sign := 1;
    ELSE
        it := OLD; sign := -1;
        UPDATE products SET stock = stock + it.quantity, updated_at = now()
        WHERE id = it.product_id AND stock IS NOT NULL
          AND EXISTS (SELECT 1 FROM appointments a
                      WHERE a.id = it.appointment_id AND a.status NOT IN ('CANCELLED', 'NO_SHOW'));
    END IF;
    UPDATE appointments
    SET products_cents = products_cents + sign * it.quantity * it.unit_price_cents,
        products_commission_cents = products_commission_cents
            + sign * round(it.quantity * it.unit_price_cents * it.commission_bps / 10000.0)::bigint
    WHERE id = it.appointment_id;
    RETURN NULL;
END $$;

-- cancelled/no-show returns the tab's stock; reopened takes it again
CREATE FUNCTION appointment_items_stock() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.status IN ('CANCELLED', 'NO_SHOW') THEN
        UPDATE products p SET stock = p.stock + i.qty, updated_at = now()
        FROM (SELECT product_id, sum(quantity) AS qty FROM appointment_items
              WHERE appointment_id = NEW.id GROUP BY product_id) i
        WHERE p.id = i.product_id AND p.stock IS NOT NULL;
    ELSE
        UPDATE products p SET stock = GREATEST(p.stock - i.qty, 0), updated_at = now()
        FROM (SELECT product_id, sum(quantity) AS qty FROM appointment_items
              WHERE appointment_id = NEW.id GROUP BY product_id) i
        WHERE p.id = i.product_id AND p.stock IS NOT NULL;
    END IF;
    RETURN NULL;
END $$;

-- deleting an active appointment returns its tab's stock here: the cascaded items then find no appointment
-- and return nothing (a cancelled one already returned it). Items can't be deleted here: Postgres refuses
-- changing the row being deleted, which their trigger would do.
CREATE FUNCTION appointment_delete_items() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF OLD.status NOT IN ('CANCELLED', 'NO_SHOW') THEN
        UPDATE products p SET stock = p.stock + i.qty, updated_at = now()
        FROM (SELECT product_id, sum(quantity) AS qty FROM appointment_items
              WHERE appointment_id = OLD.id GROUP BY product_id) i
        WHERE p.id = i.product_id AND p.stock IS NOT NULL;
    END IF;
    RETURN OLD;
END $$;
-- +goose StatementEnd

CREATE TRIGGER trg_appointments_items_stock
    AFTER UPDATE OF status ON appointments
    FOR EACH ROW WHEN ((NEW.status IN ('CANCELLED', 'NO_SHOW')) <> (OLD.status IN ('CANCELLED', 'NO_SHOW')))
    EXECUTE FUNCTION appointment_items_stock();

CREATE TRIGGER trg_appointments_delete_items
    BEFORE DELETE ON appointments
    FOR EACH ROW EXECUTE FUNCTION appointment_delete_items();

-- +goose Down
DROP TRIGGER trg_appointments_delete_items ON appointments;
DROP FUNCTION appointment_delete_items();
DROP TRIGGER trg_appointments_items_stock ON appointments;
DROP FUNCTION appointment_items_stock();
-- +goose StatementBegin
CREATE OR REPLACE FUNCTION appointment_items_sync() RETURNS trigger LANGUAGE plpgsql AS $$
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
    UPDATE appointments
    SET products_cents = products_cents + sign * it.quantity * it.unit_price_cents,
        products_commission_cents = products_commission_cents
            + sign * round(it.quantity * it.unit_price_cents * it.commission_bps / 10000.0)::bigint
    WHERE id = it.appointment_id;
    RETURN NULL;
END $$;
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
