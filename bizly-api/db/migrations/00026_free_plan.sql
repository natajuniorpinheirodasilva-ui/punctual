-- Free plan: when a trial ends (or a paid plan lapses) the company falls back to FREE instead of read-only.
-- FREE is never stored in subscriptions: loadSubscription applies it (subscription.go). It isn't sold, so it
-- stays out of the public catalog (is_active = false).
-- Paid-only features: reminders, finance (transactions), client_plans and no_branding (booking page without
-- "Agendamento por Punctual").

-- +goose Up
INSERT INTO plans (id, name, max_staff, features, sort_order, is_active)
VALUES ('FREE', 'Free', 1, '{}', 0, false);

UPDATE plans SET features = features || '{reminders,finance,client_plans,no_branding}'::text[]
WHERE id IN ('SOLO', 'TEAM', 'BUSINESS');

-- +goose Down
UPDATE plans SET features = array(
    SELECT f FROM unnest(features) AS f WHERE f NOT IN ('reminders', 'finance', 'client_plans', 'no_branding'))
WHERE id IN ('SOLO', 'TEAM', 'BUSINESS');
DELETE FROM plans WHERE id = 'FREE';
