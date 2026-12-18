-- Deposit by Pix (17/12/2026): the business may ask online clients for a deposit, paid straight to its own Pix key.
-- No money passes through Punctual: the booking page shows the key and a Pix code, the appointment waits, and the team
-- marks it paid when the Pix arrives. Unpaid past deposit_due_at, it is cancelled and the time is free again.
-- Every paid plan has it.

-- +goose Up
ALTER TABLE companies
    ADD COLUMN deposit_enabled boolean NOT NULL DEFAULT false,
    ADD COLUMN deposit_kind    text    NOT NULL DEFAULT 'PERCENT' CHECK (deposit_kind IN ('PERCENT', 'FIXED')),
    -- PERCENT: 1-100; FIXED: cents
    ADD COLUMN deposit_value   integer NOT NULL DEFAULT 30 CHECK (deposit_value > 0),
    ADD COLUMN deposit_minutes integer NOT NULL DEFAULT 60 CHECK (deposit_minutes BETWEEN 10 AND 1440),
    ADD COLUMN pix_key_type    text CHECK (pix_key_type IN ('CNPJ', 'EMAIL', 'PHONE', 'RANDOM')), -- never CPF,
    ADD COLUMN pix_key         text,
    ADD COLUMN pix_name        text,
    ADD COLUMN pix_city        text;

ALTER TABLE appointments
    ADD COLUMN deposit_cents   bigint CHECK (deposit_cents > 0),
    ADD COLUMN deposit_due_at  timestamptz,
    ADD COLUMN deposit_paid_at timestamptz,
    -- cancelled by the expiry (not by the client or the team)
    ADD COLUMN deposit_expired boolean NOT NULL DEFAULT false,
    ADD CHECK (deposit_cents IS NOT NULL OR (deposit_due_at IS NULL AND deposit_paid_at IS NULL));

-- the expiry job looks only at deposits still waiting
CREATE INDEX appointments_deposit_pending ON appointments (deposit_due_at)
    WHERE deposit_cents IS NOT NULL AND deposit_paid_at IS NULL AND status = 'SCHEDULED';

UPDATE plans SET features = features || '{deposit}'::text[] WHERE id IN ('SOLO', 'DUO', 'TEAM', 'TEAM_PLUS', 'BUSINESS');

-- the bell tells the team when a deposit didn't come and the time was freed
ALTER TABLE notifications DROP CONSTRAINT notifications_kind_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_kind_check CHECK (kind IN ('booking', 'cancel', 'reschedule', 'trial', 'deposit_expired'));

-- +goose Down
DELETE FROM notifications WHERE kind = 'deposit_expired';
ALTER TABLE notifications DROP CONSTRAINT notifications_kind_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_kind_check CHECK (kind IN ('booking', 'cancel', 'reschedule', 'trial'));
UPDATE plans SET features = array_remove(features, 'deposit');
DROP INDEX appointments_deposit_pending;
ALTER TABLE appointments DROP COLUMN deposit_cents, DROP COLUMN deposit_due_at, DROP COLUMN deposit_paid_at, DROP COLUMN deposit_expired;
ALTER TABLE companies DROP COLUMN deposit_enabled, DROP COLUMN deposit_kind, DROP COLUMN deposit_value,
    DROP COLUMN deposit_minutes, DROP COLUMN pix_key_type, DROP COLUMN pix_key, DROP COLUMN pix_name, DROP COLUMN pix_city;
