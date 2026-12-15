-- New accounts start on the Free plan, with no trial (15/12/2026): plan FREE with status FREE. Trials already
-- running go on until their end date.

-- +goose Up
ALTER TYPE subscription_status ADD VALUE IF NOT EXISTS 'FREE';

-- +goose Down
-- the enum value stays (Postgres can't drop one); a trial with no end date also answers as the free plan
UPDATE subscriptions SET status = 'TRIALING', trial_ends_at = NULL WHERE status::text = 'FREE';
