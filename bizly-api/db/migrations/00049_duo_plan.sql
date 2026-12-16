-- Duo plan for two people (15/12/2026), between Solo and Team: everything Solo has plus the commission report.
-- Stock, client plans and choosing the link's address still start at Team.

-- +goose Up
UPDATE plans SET sort_order = sort_order + 1 WHERE id IN ('TEAM', 'TEAM_PLUS', 'BUSINESS');

INSERT INTO plans (id, name, max_staff, features, sort_order, is_active)
SELECT 'DUO', 'Duo', 2, features || '{staff_reports}'::text[], 2, true FROM plans WHERE id = 'SOLO';

INSERT INTO plan_prices (plan_id, currency, base_cents, included_staff, per_staff_cents)
VALUES ('DUO', 'BRL', 6990, 2, 0);

-- +goose Down
UPDATE subscriptions SET plan_id = 'TEAM' WHERE plan_id = 'DUO';
UPDATE subscriptions SET billing_plan_id = 'TEAM' WHERE billing_plan_id = 'DUO';
UPDATE subscriptions SET upgrade_plan_id = 'TEAM' WHERE upgrade_plan_id = 'DUO';
DELETE FROM plans WHERE id = 'DUO';
UPDATE plans SET sort_order = sort_order - 1 WHERE id IN ('TEAM', 'TEAM_PLUS', 'BUSINESS');
