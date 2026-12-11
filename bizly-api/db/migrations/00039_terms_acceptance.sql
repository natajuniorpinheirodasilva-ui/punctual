-- +goose Up
-- proof of consent (LGPD): when and which version of the Terms/Privacy the owner accepted at sign-up
ALTER TABLE users
    ADD COLUMN terms_accepted_at TIMESTAMPTZ,
    ADD COLUMN terms_version TEXT;

-- +goose Down
ALTER TABLE users
    DROP COLUMN terms_version,
    DROP COLUMN terms_accepted_at;
