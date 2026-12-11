-- +goose Up
-- Free accounts nobody uses are erased (privacy policy): warned after 60 days without activity, deleted 30 days
-- after the warning. last_seen_at moves on login and on the daily session renewal.
ALTER TABLE users ADD COLUMN last_seen_at TIMESTAMPTZ;
UPDATE users u SET last_seen_at = GREATEST(u.created_at,
    (SELECT max(s.created_at) FROM sessions s WHERE s.user_id = u.id),
    (SELECT max(s.expires_at) - interval '7 days' FROM sessions s WHERE s.user_id = u.id));

ALTER TABLE companies ADD COLUMN inactive_warned_at TIMESTAMPTZ;

-- +goose Down
ALTER TABLE companies DROP COLUMN inactive_warned_at;
ALTER TABLE users DROP COLUMN last_seen_at;
