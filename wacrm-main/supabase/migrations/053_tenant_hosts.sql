-- ============================================================
-- 053_tenant_hosts
--
-- Host registry mapping custom domains / platform hostnames to
-- their owning scope. `platform` rows point at the control plane
-- itself (reseller_id NULL); `reseller` rows map a reseller host.
--
-- Control-plane table: service_role owns writes (bypasses RLS);
-- platform members get read-only access.
-- ADDITIVE & IDEMPOTENT. Follows 048–050 conventions.
-- ============================================================

CREATE TABLE IF NOT EXISTS tenant_hosts (
  host TEXT PRIMARY KEY,
  reseller_id UUID REFERENCES resellers(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('platform', 'reseller')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT tenant_hosts_lowercase_check CHECK (host = lower(host)),
  CONSTRAINT tenant_hosts_kind_scope_check CHECK (
    (kind = 'platform' AND reseller_id IS NULL)
    OR (kind = 'reseller' AND reseller_id IS NOT NULL)
  )
);

COMMENT ON TABLE tenant_hosts IS
  'Hostname registry: platform hostnames (reseller_id NULL) and reseller-owned custom hosts.';

-- ============================================================
-- RLS
--
-- Service_role bypasses RLS (Supabase default) and owns every
-- write path — no client INSERT/UPDATE/DELETE policies. Platform
-- members may read.
-- ============================================================
ALTER TABLE tenant_hosts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_hosts_select ON tenant_hosts;
CREATE POLICY tenant_hosts_select ON tenant_hosts
  FOR SELECT USING ((SELECT is_platform_member('support')));
