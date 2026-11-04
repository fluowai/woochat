-- ============================================================
-- 059_stack_access_credentials
--
-- Credencial de controlo de cada stack self-hosted:
--   * installation_id — a stack gerada para um super admin
--   * password_hash   — hash scrypt da senha de controlo (nunca em claro)
--
-- O control plane emite a senha uma única vez (no download do pacote de
-- instalação) e guarda apenas o hash. A stack usa a senha no arranque
-- (src/lib/licensing/boot-gate.ts) e nos endpoints de controlo.
--
-- Control-plane table: service_role escreve; nenhum papel de cliente
-- lê. ADDITIVE & IDEMPOTENT. Follows 048–050 conventions.
-- ============================================================

CREATE TABLE IF NOT EXISTS stack_access_credentials (
  installation_id TEXT PRIMARY KEY,
  reseller_id UUID NOT NULL REFERENCES resellers(id) ON DELETE CASCADE,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  rotated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  rotated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_stack_access_credentials_reseller
  ON stack_access_credentials(reseller_id);

COMMENT ON TABLE stack_access_credentials IS
  'Hash scrypt da senha de controlo de cada stack self-hosted; a senha em claro só existe no .env da stack.';

-- ============================================================
-- RLS
--
-- Service_role bypasses RLS (Supabase default) and owns every write
-- path — no client policies, matching the stack_licenses convention
-- in 051.
-- ============================================================
ALTER TABLE stack_access_credentials ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS stack_access_credentials_select ON stack_access_credentials;
CREATE POLICY stack_access_credentials_select ON stack_access_credentials
  FOR SELECT USING ((SELECT is_platform_member('support')));
