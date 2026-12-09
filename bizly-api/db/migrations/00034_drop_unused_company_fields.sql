-- +goose Up
-- Business fields never shown or used anywhere: not keeping data we have no reason to hold (LGPD).
-- Phone and address stay: the booking page shows them.
ALTER TABLE companies DROP COLUMN tax_id, DROP COLUMN email, DROP COLUMN website;

-- +goose Down
ALTER TABLE companies ADD COLUMN tax_id text, ADD COLUMN email text, ADD COLUMN website text;
