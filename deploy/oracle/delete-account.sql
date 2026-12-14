-- Paying account? Cancel its subscription in Asaas first, or Asaas keeps charging.
-- Deletes a business and every record of it (LGPD erasure request), plus its people who are not in
-- another business. Run as the database owner, after confirming the request came from the owner's email:
--   sudo -u postgres psql bizly -v company=<company uuid> -f delete-account.sql
-- Backups keep the data until they expire (30 days); the privacy policy says so.
\set ON_ERROR_STOP on
BEGIN;

CREATE TEMP TABLE doomed_users ON COMMIT DROP AS
    SELECT user_id FROM memberships WHERE company_id = :'company';

-- everything with company_id goes with the company (ON DELETE CASCADE); the admin audit keeps the row without it
DELETE FROM companies WHERE id = :'company';

-- people left without any business; invitations they sent to other businesses go too
DELETE FROM invitations WHERE invited_by IN (
    SELECT user_id FROM doomed_users d WHERE NOT EXISTS (SELECT 1 FROM memberships m WHERE m.user_id = d.user_id));
DELETE FROM users WHERE id IN (
    SELECT user_id FROM doomed_users d WHERE NOT EXISTS (SELECT 1 FROM memberships m WHERE m.user_id = d.user_id));

SELECT count(*) AS companies_left FROM companies WHERE id = :'company';
COMMIT;
