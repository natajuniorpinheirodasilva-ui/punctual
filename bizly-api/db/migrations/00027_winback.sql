-- "Clients who stopped coming": when the business last sent a client the come-back message, so the list
-- hides them for a while instead of asking again every day.

-- +goose Up
ALTER TABLE customers ADD COLUMN winback_sent_at timestamptz;
UPDATE plans SET features = features || '{winback}'::text[] WHERE id IN ('SOLO', 'TEAM', 'BUSINESS');

-- +goose Down
UPDATE plans SET features = array_remove(features, 'winback') WHERE id IN ('SOLO', 'TEAM', 'BUSINESS');
ALTER TABLE customers DROP COLUMN winback_sent_at;
