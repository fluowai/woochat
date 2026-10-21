-- ============================================================
-- 049_woodesk_resellers
--
-- Woodesk Comercial — Stage 4: Reseller multi-tenancy & Super Admin:
--   * resellers         — Partner reseller organizations
--   * reseller_members  — Super Admins and support agents per reseller
--   * accounts.reseller_id — Binding customer accounts to their partner
--
-- Strict multi-tenant isolation via RLS. ADDITIVE & IDEMPOTENT.
-- ============================================================

-- ============================================================
-- 1. Resellers and membership
-- ============================================================
CREATE TABLE IF NOT EXISTS resellers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  document TEXT,
  contact_email TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'trial')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reseller_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reseller_id UUID NOT NULL REFERENCES resellers(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'super_admin' CHECK (role IN ('super_admin', 'support')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT reseller_members_unique UNIQUE (reseller_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_reseller_members_user ON reseller_members(user_id);
CREATE INDEX IF NOT EXISTS idx_reseller_members_reseller ON reseller_members(reseller_id);

-- ============================================================
-- 2. Link accounts to their reseller
-- ============================================================
ALTER TABLE accounts
  ADD COLUMN IF NOT EXISTS reseller_id UUID REFERENCES resellers(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_accounts_reseller ON accounts(reseller_id);

-- ============================================================
-- 3. Security helper & RLS
-- ============================================================
CREATE OR REPLACE FUNCTION is_reseller_member(target_reseller_id UUID, required_role TEXT DEFAULT 'support')
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM reseller_members
    WHERE reseller_id = target_reseller_id
      AND user_id = auth.uid()
      AND (
        required_role = 'support'
        OR (required_role = 'super_admin' AND role = 'super_admin')
      )
  );
$$;

ALTER TABLE resellers ENABLE ROW LEVEL SECURITY;
ALTER TABLE reseller_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS resellers_select ON resellers;
DROP POLICY IF EXISTS resellers_admin ON resellers;

CREATE POLICY resellers_select ON resellers
  FOR SELECT USING (
    is_reseller_member(id, 'support')
    OR (SELECT is_platform_member('support'))
  );

CREATE POLICY resellers_admin ON resellers
  FOR ALL USING (
    is_reseller_member(id, 'super_admin')
    OR (SELECT is_platform_member('mega_admin'))
  );

DROP POLICY IF EXISTS reseller_members_select ON reseller_members;
DROP POLICY IF EXISTS reseller_members_admin ON reseller_members;

CREATE POLICY reseller_members_select ON reseller_members
  FOR SELECT USING (
    is_reseller_member(reseller_id, 'support')
    OR (SELECT is_platform_member('support'))
  );

CREATE POLICY reseller_members_admin ON reseller_members
  FOR ALL USING (
    is_reseller_member(reseller_id, 'super_admin')
    OR (SELECT is_platform_member('mega_admin'))
  );

-- Allow reseller members to view customer accounts assigned to their dealership
DROP POLICY IF EXISTS accounts_reseller_select ON accounts;
CREATE POLICY accounts_reseller_select ON accounts
  FOR SELECT USING (
    reseller_id IS NOT NULL AND is_reseller_member(reseller_id, 'support')
  );
