-- ============================================================
-- 050_woodesk_whitelabel_licenses
--
-- Woodesk Comercial — Stage 5: White Label, Custom Domains & Offline Licensing:
--   * licenses        — Installation license records with offline grace period
--   * brand_settings  — Dynamic white label visual identity per reseller/tenant
--
-- ADDITIVE & IDEMPOTENT.
-- ============================================================

-- ============================================================
-- 1. Installation Licenses
-- ============================================================
CREATE TABLE IF NOT EXISTS licenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  installation_id TEXT NOT NULL UNIQUE,
  reseller_id UUID REFERENCES resellers(id) ON DELETE SET NULL,
  license_key TEXT NOT NULL,
  plan_code TEXT NOT NULL DEFAULT 'enterprise',
  valid_until TIMESTAMPTZ NOT NULL,
  grace_period_days INTEGER NOT NULL DEFAULT 14,
  signature TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE licenses ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS licenses_select ON licenses;
DROP POLICY IF EXISTS licenses_admin ON licenses;

CREATE POLICY licenses_select ON licenses
  FOR SELECT USING (
    (reseller_id IS NOT NULL AND is_reseller_member(reseller_id, 'support'))
    OR (SELECT is_platform_member('support'))
  );

CREATE POLICY licenses_admin ON licenses
  FOR ALL USING ((SELECT is_platform_member('mega_admin')));

-- ============================================================
-- 2. Dynamic Brand Settings (White Label)
-- ============================================================
CREATE TABLE IF NOT EXISTS brand_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scope_type TEXT NOT NULL CHECK (scope_type IN ('platform', 'reseller', 'account')),
  scope_id UUID NOT NULL,
  brand_name TEXT NOT NULL,
  short_name TEXT NOT NULL,
  logo_url TEXT,
  favicon_url TEXT,
  primary_color TEXT DEFAULT '#2563eb',
  custom_domain TEXT UNIQUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT brand_settings_scope_unique UNIQUE (scope_type, scope_id)
);

CREATE INDEX IF NOT EXISTS idx_brand_settings_custom_domain ON brand_settings(custom_domain);

ALTER TABLE brand_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS brand_settings_select ON brand_settings;
DROP POLICY IF EXISTS brand_settings_admin ON brand_settings;

CREATE POLICY brand_settings_select ON brand_settings
  FOR SELECT USING (TRUE);

CREATE POLICY brand_settings_admin ON brand_settings
  FOR ALL USING (
    (scope_type = 'platform' AND (SELECT is_platform_member('mega_admin')))
    OR (scope_type = 'reseller' AND is_reseller_member(scope_id, 'super_admin'))
    OR (scope_type = 'account' AND is_account_member(scope_id, 'admin'))
  );
