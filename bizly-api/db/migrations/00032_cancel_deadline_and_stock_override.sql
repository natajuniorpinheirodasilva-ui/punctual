-- 1. Each business chooses until when the client may cancel or reschedule through their link
--    (minutes before the appointment; 0 = until it starts, the old behaviour).
-- 2. A tab item can be sold without taking stock ("sell anyway": the stock count was wrong). Such an item never
--    gives stock back either.

-- +goose Up
ALTER TABLE companies ADD COLUMN cancel_min_minutes integer NOT NULL DEFAULT 0
    CHECK (cancel_min_minutes BETWEEN 0 AND 10080);
ALTER TABLE appointment_items ADD COLUMN stock_taken boolean NOT NULL DEFAULT true;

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
        WHERE id = it.product_id AND stock IS NOT NULL AND it.stock_taken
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

CREATE OR REPLACE FUNCTION appointment_items_stock() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.status IN ('CANCELLED', 'NO_SHOW') THEN
        UPDATE products p SET stock = p.stock + i.qty, updated_at = now()
        FROM (SELECT product_id, sum(quantity) AS qty FROM appointment_items
              WHERE appointment_id = NEW.id AND stock_taken GROUP BY product_id) i
        WHERE p.id = i.product_id AND p.stock IS NOT NULL;
    ELSE
        UPDATE products p SET stock = GREATEST(p.stock - i.qty, 0), updated_at = now()
        FROM (SELECT product_id, sum(quantity) AS qty FROM appointment_items
              WHERE appointment_id = NEW.id AND stock_taken GROUP BY product_id) i
        WHERE p.id = i.product_id AND p.stock IS NOT NULL;
    END IF;
    RETURN NULL;
END $$;

CREATE OR REPLACE FUNCTION appointment_delete_items() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF OLD.status NOT IN ('CANCELLED', 'NO_SHOW') THEN
        UPDATE products p SET stock = p.stock + i.qty, updated_at = now()
        FROM (SELECT product_id, sum(quantity) AS qty FROM appointment_items
              WHERE appointment_id = OLD.id AND stock_taken GROUP BY product_id) i
        WHERE p.id = i.product_id AND p.stock IS NOT NULL;
    END IF;
    RETURN OLD;
END $$;
-- +goose StatementEnd

-- +goose Down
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

CREATE OR REPLACE FUNCTION appointment_items_stock() RETURNS trigger LANGUAGE plpgsql AS $$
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

CREATE OR REPLACE FUNCTION appointment_delete_items() RETURNS trigger LANGUAGE plpgsql AS $$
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
ALTER TABLE appointment_items DROP COLUMN stock_taken;
ALTER TABLE companies DROP COLUMN cancel_min_minutes;
