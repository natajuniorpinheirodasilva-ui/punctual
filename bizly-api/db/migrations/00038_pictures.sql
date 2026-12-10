-- Business logo and profile photos: small JPEGs (256 px, re-encoded by the API), kept in the database so the
-- daily backup carries them. Separate tables keep the bytes out of every companies/users query.
-- No RLS (like companies and users): the API scopes writes by the token's ids; reads are public by design
-- (they appear on the booking page).

-- +goose Up
CREATE TABLE company_logos (
    company_id uuid PRIMARY KEY REFERENCES companies (id) ON DELETE CASCADE,
    data       bytea NOT NULL CHECK (octet_length(data) <= 300000),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE user_photos (
    user_id    uuid PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    data       bytea NOT NULL CHECK (octet_length(data) <= 300000),
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- +goose Down
DROP TABLE user_photos;
DROP TABLE company_logos;
