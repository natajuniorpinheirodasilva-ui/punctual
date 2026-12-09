-- Access records the Marco Civil da Internet (Lei 12.965/2014, art. 15) requires an application provider to
-- keep for 6 months: who (IP, and the source port when we see it), when (UTC) and what (login, online booking...).
-- Kept apart from sessions, which are cleaned up after 30 days. Not tied to users by FK: the record must outlive
-- a deleted account. Handed over only by court order; the API can add and purge rows, never read them.
-- No RLS: written before a tenant is known (login) and never read by the API.

-- +goose Up
CREATE TABLE access_logs (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    at         timestamptz NOT NULL DEFAULT now(),
    event      text NOT NULL CHECK (event IN ('login', 'booking', 'booking_cancel', 'password_reset')),
    ip         text NOT NULL,
    port       integer CHECK (port BETWEEN 0 AND 65535),
    user_id    uuid,
    company_id uuid
);
CREATE INDEX access_logs_at_idx ON access_logs (at);

REVOKE ALL ON access_logs FROM bizly_app;
GRANT INSERT, DELETE ON access_logs TO bizly_app;
-- the purge's WHERE needs to read the date; IP and ids stay unreadable
GRANT SELECT (at) ON access_logs TO bizly_app;

-- +goose Down
DROP TABLE access_logs;
