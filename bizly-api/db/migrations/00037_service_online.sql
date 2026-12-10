-- Services the owner books only by hand (e.g. chemical treatments agreed in person): hidden from the
-- public booking link but still usable in the dashboard.

-- +goose Up
ALTER TABLE services ADD COLUMN online boolean NOT NULL DEFAULT true;

-- +goose Down
ALTER TABLE services DROP COLUMN online;
