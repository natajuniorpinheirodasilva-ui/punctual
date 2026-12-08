-- Regular clients ("every Friday at 18:00"): the occurrences are created at once and share series_id, so
-- "cancel this one and the next ones" finds them. No series table: each occurrence is a normal appointment.
-- Also companies.features_off: optional tools the business chose to hide (winback, recurring, tabs...).

-- +goose Up
ALTER TABLE appointments ADD COLUMN series_id uuid;
CREATE INDEX idx_appointments_series ON appointments (series_id, starts_at) WHERE series_id IS NOT NULL;
ALTER TABLE companies ADD COLUMN features_off text[] NOT NULL DEFAULT '{}';

-- +goose Down
ALTER TABLE companies DROP COLUMN features_off;
DROP INDEX idx_appointments_series;
ALTER TABLE appointments DROP COLUMN series_id;
