-- New tiers (07/12/2026): Solo 1 person R$ 49,90, Team up to 5 R$ 99,90, Business up to 15 R$ 179,90.
-- Existing teams above the new cap keep their members; only adding new ones is blocked.

-- +goose Up

UPDATE plans SET max_staff = 5  WHERE id = 'TEAM';
UPDATE plans SET max_staff = 15 WHERE id = 'BUSINESS';

UPDATE plan_prices SET base_cents = 4990                       WHERE plan_id = 'SOLO'     AND currency = 'BRL';
UPDATE plan_prices SET base_cents = 9990,  included_staff = 5  WHERE plan_id = 'TEAM'     AND currency = 'BRL';
UPDATE plan_prices SET base_cents = 17990, included_staff = 15 WHERE plan_id = 'BUSINESS' AND currency = 'BRL';

-- +goose Down

UPDATE plans SET max_staff = 10   WHERE id = 'TEAM';
UPDATE plans SET max_staff = NULL WHERE id = 'BUSINESS';

UPDATE plan_prices SET base_cents = 5990                       WHERE plan_id = 'SOLO'     AND currency = 'BRL';
UPDATE plan_prices SET base_cents = 11990, included_staff = 10 WHERE plan_id = 'TEAM'     AND currency = 'BRL';
UPDATE plan_prices SET base_cents = 19990, included_staff = 1  WHERE plan_id = 'BUSINESS' AND currency = 'BRL';
