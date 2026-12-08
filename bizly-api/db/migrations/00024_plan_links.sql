-- Personal booking link of a plan subscriber: a signed token (subscription id + link_version). Making a new
-- link bumps the version, so the old one stops working. plan_link_only: online bookings use a plan only
-- through that link (off by default: the client is recognized by email, or phone + first name).

-- +goose Up
ALTER TABLE client_subscriptions ADD COLUMN link_version integer NOT NULL DEFAULT 1;
ALTER TABLE companies ADD COLUMN plan_link_only boolean NOT NULL DEFAULT false;

-- +goose Down
ALTER TABLE companies DROP COLUMN plan_link_only;
ALTER TABLE client_subscriptions DROP COLUMN link_version;
