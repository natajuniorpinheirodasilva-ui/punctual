-- Plans tell apart by what they do, not only by team size (15/12/2026). Stock, client plans and choosing the
-- link's address start at Team. New Team Plus (15 people) between Team and Business, which now holds 50.

-- +goose Up
UPDATE plans SET sort_order = 4, max_staff = 50 WHERE id = 'BUSINESS';

INSERT INTO plans (id, name, max_staff, features, sort_order, is_active)
SELECT 'TEAM_PLUS', 'Team Plus', 15, features, 3, true FROM plans WHERE id = 'TEAM';

INSERT INTO plan_prices (plan_id, currency, base_cents, included_staff, per_staff_cents)
VALUES ('TEAM_PLUS', 'BRL', 15990, 15, 0);
UPDATE plan_prices SET included_staff = 50 WHERE plan_id = 'BUSINESS' AND currency = 'BRL';

UPDATE plans SET features = features || '{custom_slug}'::text[] WHERE id IN ('TEAM', 'TEAM_PLUS', 'BUSINESS');
-- client_plans_keep: whoever moves down to Solo goes on serving the subscribers it already has
UPDATE plans SET features = features || '{client_plans_keep}'::text[] WHERE id IN ('SOLO', 'TEAM', 'TEAM_PLUS', 'BUSINESS');
UPDATE plans SET features = array_remove(array_remove(features, 'tabs'), 'client_plans') WHERE id = 'SOLO';

-- +goose Down
UPDATE subscriptions SET plan_id = 'BUSINESS' WHERE plan_id = 'TEAM_PLUS';
UPDATE subscriptions SET billing_plan_id = 'BUSINESS' WHERE billing_plan_id = 'TEAM_PLUS';
UPDATE subscriptions SET upgrade_plan_id = 'BUSINESS' WHERE upgrade_plan_id = 'TEAM_PLUS';
DELETE FROM plans WHERE id = 'TEAM_PLUS';
UPDATE plans SET sort_order = 3, max_staff = 15 WHERE id = 'BUSINESS';
UPDATE plan_prices SET included_staff = 15 WHERE plan_id = 'BUSINESS' AND currency = 'BRL';
UPDATE plans SET features = array_remove(array_remove(features, 'custom_slug'), 'client_plans_keep');
UPDATE plans SET features = features || '{client_plans,tabs}'::text[] WHERE id = 'SOLO';
