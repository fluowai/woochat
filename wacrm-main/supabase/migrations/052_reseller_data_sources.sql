-- ============================================================
-- 052_reseller_data_sources
--
-- Per-reseller outbound data-source credentials (own Supabase
-- project and optional MinIO). Secrets are AES-256-GCM encrypted
-- app-side (src/lib/crypto/secrets.ts) before storage; the DEK is
-- wrapped by the platform master key.
--
-- Control-plane table: reseller super_admins write their own row;
-- reads of *_enc columns are service_role only (masked reads are
-- handled by the API, not by RLS).
-- ADDITIVE & IDEMPOTENT. Follows 048–050 conventions.
-- ============================================================

CREATE TABLE IF NOT EXISTS reseller_data_sources (
  reseller_id UUID PRIMARY KEY REFERENCES resellers(id) ON DELETE CASCADE,
  supabase_url TEXT NOT NULL,
  supabase_anon_key_enc TEXT NOT NULL,
  supabase_service_role_key_enc TEXT NOT NULL,
  dek_wrapped TEXT NOT NULL,
  storage_provider TEXT NOT NULL DEFAULT 'supabase' CHECK (storage_provider IN ('supabase', 'minio')),
  minio_endpoint TEXT,
  minio_region TEXT,
  minio_bucket TEXT,
  minio_access_key_enc TEXT,
  minio_secret_key_enc TEXT,
  status TEXT NOT NULL DEFAULT 'untested' CHECK (status IN ('untested', 'ok', 'error')),
  last_tested_at TIMESTAMPTZ,
  last_test_result JSONB,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT reseller_data_sources_minio_check CHECK (
    storage_provider <> 'minio'
    OR (
      minio_endpoint IS NOT NULL
      AND minio_bucket IS NOT NULL
      AND minio_access_key_enc IS NOT NULL
      AND minio_secret_key_enc IS NOT NULL
    )
  )
);

COMMENT ON TABLE reseller_data_sources IS
  'Per-reseller outbound data-source credentials; *_enc values are AES-256-GCM ciphertexts, dek_wrapped is the DEK wrapped by the platform master key.';

-- updated_at trigger (reuse update_updated_at_column from 001)
DROP TRIGGER IF EXISTS set_updated_at ON reseller_data_sources;
CREATE TRIGGER set_updated_at BEFORE UPDATE ON reseller_data_sources
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================================
-- RLS
--
-- INSERT/UPDATE: own reseller, super_admin role (049 helper).
-- SELECT: denied to every client role — encrypted columns never
-- leave PostgREST unmasked; service_role bypasses RLS entirely.
-- No DELETE policy — removal is service_role only.
-- ============================================================
ALTER TABLE reseller_data_sources ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS reseller_data_sources_insert ON reseller_data_sources;
DROP POLICY IF EXISTS reseller_data_sources_update ON reseller_data_sources;
DROP POLICY IF EXISTS reseller_data_sources_select ON reseller_data_sources;

CREATE POLICY reseller_data_sources_insert ON reseller_data_sources
  FOR INSERT WITH CHECK (is_reseller_member(reseller_id, 'super_admin'));

CREATE POLICY reseller_data_sources_update ON reseller_data_sources
  FOR UPDATE USING (is_reseller_member(reseller_id, 'super_admin'))
  WITH CHECK (is_reseller_member(reseller_id, 'super_admin'));

CREATE POLICY reseller_data_sources_select ON reseller_data_sources
  FOR SELECT USING (FALSE);
