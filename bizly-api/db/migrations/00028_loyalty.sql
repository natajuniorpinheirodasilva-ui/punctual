-- Loyalty card: every loyalty_goal visits the client earns loyalty_reward (e.g. 10 haircuts -> 1 free).
-- A visit is an appointment that happened (past, not cancelled or no-show), one per day. Using the reward
-- records a redemption; the count starts over from it. loyalty_goal NULL = off.

-- +goose Up
ALTER TABLE companies
    ADD COLUMN loyalty_goal integer CHECK (loyalty_goal BETWEEN 2 AND 50),
    ADD COLUMN loyalty_reward text NOT NULL DEFAULT '' CHECK (length(loyalty_reward) <= 80);

CREATE TABLE loyalty_redemptions (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id  uuid NOT NULL REFERENCES companies (id) ON DELETE CASCADE,
    customer_id uuid NOT NULL,
    created_by  uuid REFERENCES users (id) ON DELETE SET NULL,
    created_at  timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (company_id, customer_id) REFERENCES customers (company_id, id) ON DELETE CASCADE
);
CREATE INDEX idx_loyalty_redemptions_customer ON loyalty_redemptions (customer_id, created_at DESC);

ALTER TABLE loyalty_redemptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON loyalty_redemptions USING (company_id = app_current_company()) WITH CHECK (company_id = app_current_company());
GRANT SELECT, INSERT, DELETE ON loyalty_redemptions TO bizly_app;

UPDATE plans SET features = features || '{loyalty}'::text[] WHERE id IN ('SOLO', 'TEAM', 'BUSINESS');

-- +goose Down
UPDATE plans SET features = array_remove(features, 'loyalty') WHERE id IN ('SOLO', 'TEAM', 'BUSINESS');
DROP TABLE loyalty_redemptions;
ALTER TABLE companies DROP COLUMN loyalty_reward, DROP COLUMN loyalty_goal;
