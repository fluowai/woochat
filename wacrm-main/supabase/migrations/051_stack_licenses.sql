-- ============================================================
-- 051_stack_licenses
--
-- Woodesk Comercial — Stage 6: Stack licenses for hosted and
-- self-hosted installations:
--   * stack_licenses  — issued licenses (JTI-keyed, offline grace)
--   * license_denials — denial evidence served to revoked/expired stacks
--   * stacks          — registered installations and heartbeats
--
-- Control-plane tables: service_role performs all writes (bypasses
-- RLS); platform members get read-only access.
-- ADDITIVE & IDEMPOTENT. Follows 048–050 conventions.
-- ============================================================

-- ============================================================
-- 1. Licenses
-- ============================================================
CREATE TABLE IF NOT EXISTS stack_licenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reseller_id UUID NOT NULL REFERENCES resellers(id) ON DELETE CASCADE,
  installation_id TEXT NOT NULL,
  jti UUID NOT NULL UNIQUE,
  license_key TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('hosted', 'self_hosted')),
  valid_until TIMESTAMPTZ NOT NULL,
  grace_period_days INTEGER NOT NULL DEFAULT 0,
  features JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked', 'expired')),
  issued_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ,
  revoked_reason TEXT
);

CREATE INDEX IF NOT EXISTS idx_stack_licenses_reseller ON stack_licenses(reseller_id);
CREATE INDEX IF NOT EXISTS idx_stack_licenses_status ON stack_licenses(status);

COMMENT ON TABLE stack_licenses IS
  'Licenses issued by resellers/platform to stack installations; JTI is the offline-validation identity.';
COMMENT ON COLUMN stack_licenses.features IS
  'Feature entitlements granted by this license (JSON object).';
COMMENT ON COLUMN stack_licenses.grace_period_days IS
  'Days a self-hosted stack may keep running past valid_until while offline.';

-- ============================================================
-- 2. Denials
-- ============================================================
CREATE TABLE IF NOT EXISTS license_denials (
  jti UUID PRIMARY KEY,
  license_id UUID REFERENCES stack_licenses(id) ON DELETE CASCADE,
  revoked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reason TEXT
);

COMMENT ON TABLE license_denials IS
  'Denylist entries for revoked/expired JTIs, consulted by stacks during offline validation.';

-- ============================================================
-- 3. Stacks
-- ============================================================
CREATE TABLE IF NOT EXISTS stacks (
  installation_id TEXT PRIMARY KEY,
  reseller_id UUID NOT NULL REFERENCES resellers(id) ON DELETE CASCADE,
  license_id UUID REFERENCES stack_licenses(id),
  mode TEXT NOT NULL CHECK (mode IN ('hosted', 'self_hosted')),
  app_version TEXT,
  host TEXT,
  last_seen TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'locked', 'unknown')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_stacks_reseller ON stacks(reseller_id);
CREATE INDEX IF NOT EXISTS idx_stacks_last_seen ON stacks(last_seen);

COMMENT ON TABLE stacks IS
  'Registered stack installations with heartbeat and license binding.';

-- ============================================================
-- 4. RLS
--
-- Service_role bypasses RLS (Supabase default) and owns every
-- write path — no client INSERT/UPDATE/DELETE policies, matching
-- the automation_logs / flow_runs convention in 017. Platform
-- members may read.
-- ============================================================
ALTER TABLE stack_licenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE license_denials ENABLE ROW LEVEL SECURITY;
ALTER TABLE stacks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS stack_licenses_select ON stack_licenses;
CREATE POLICY stack_licenses_select ON stack_licenses
  FOR SELECT USING ((SELECT is_platform_member('support')));

DROP POLICY IF EXISTS license_denials_select ON license_denials;
CREATE POLICY license_denials_select ON license_denials
  FOR SELECT USING ((SELECT is_platform_member('support')));

DROP POLICY IF EXISTS stacks_select ON stacks;
CREATE POLICY stacks_select ON stacks
  FOR SELECT USING ((SELECT is_platform_member('support')));
