-- ============================================================
-- 058_hierarchical_audit_actor_role
--
-- Woodesk Comercial — Hierarchical Restructuring Audit Trail:
--   * audit_log.actor_role — Traceability of actor's hierarchical level
--     ('mega_admin', 'super_admin', 'admin', 'agent', 'system')
--   * Enhanced RLS policies supporting 4-tier visibility:
--     1. Mega Admin: Full global audit log visibility
--     2. Super Admin: Visibility of audit logs across accounts of their reseller
--     3. Company Admin: Visibility of audit logs within their account
--
-- Non-destructive, additive, and idempotent.
-- ============================================================

-- 1. Add actor_role column if it does not already exist
ALTER TABLE audit_log
  ADD COLUMN IF NOT EXISTS actor_role TEXT;

-- 2. Index for fast filtering and analytics by actor_role
CREATE INDEX IF NOT EXISTS idx_audit_log_actor_role ON audit_log(actor_role);

-- 3. Update RLS policies to support the four-tier hierarchy
DROP POLICY IF EXISTS audit_log_select ON audit_log;
CREATE POLICY audit_log_select ON audit_log
  FOR SELECT USING (
    -- Mega Admin / Platform Support
    (SELECT is_platform_member('support'))
    -- Company Admin / Owner
    OR (account_id IS NOT NULL AND is_account_member(account_id, 'admin'))
    -- Super Admin (reseller member seeing accounts linked to their reseller)
    OR (
      account_id IS NOT NULL AND EXISTS (
        SELECT 1 FROM accounts a
        WHERE a.id = audit_log.account_id
          AND a.reseller_id IS NOT NULL
          AND is_reseller_member(a.reseller_id, 'support')
      )
    )
  );

DROP POLICY IF EXISTS audit_log_insert ON audit_log;
CREATE POLICY audit_log_insert ON audit_log
  FOR INSERT WITH CHECK (
    -- Platform admin / support
    (SELECT is_platform_member('support'))
    -- Account admin or authenticated account actor
    OR (account_id IS NOT NULL AND is_account_member(account_id, 'agent'))
  );
