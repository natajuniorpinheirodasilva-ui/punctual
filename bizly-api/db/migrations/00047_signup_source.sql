-- +goose Up
-- where the owner came from at sign-up: a link tag (?ref=instagram) or the previous site's name; 'direct' when
-- there was neither, NULL for accounts older than this column
ALTER TABLE companies ADD COLUMN IF NOT EXISTS signup_source TEXT;

-- +goose Down
ALTER TABLE companies DROP COLUMN IF EXISTS signup_source;
