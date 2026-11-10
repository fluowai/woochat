-- ============================================================
-- 071_tenant_integrations.sql
--
-- Woodesk / WooChat — Central de Integrações por Tenant
-- Armazena credenciais encriptadas (AES-256-GCM) e configurações
-- de serviços de terceiros cadastradas pelo próprio usuário/empresa.
--
-- Providers suportados:
--   - google_places (Google Maps / Places API)
--   - cnpj_provider (BrasilAPI, ReceitaWS, CNPJ.ws)
--   - ai_provider (OpenAI, Gemini, Anthropic, Groq, Custom LLM)
--   - smtp (E-mail Outbound)
--   - imap (E-mail Inbound)
--   - calendar (Google Calendar, Cal.com, Calendly)
--   - webhook (Webhooks Externos)
--
-- Idempotente, não-destrutiva e com RLS restrito.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.tenant_integrations (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id            uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  provider_type         text NOT NULL,
  provider_name         text NOT NULL,
  credentials_encrypted text NOT NULL,
  config                jsonb NOT NULL DEFAULT '{}'::jsonb,
  status                text NOT NULL DEFAULT 'untested' CHECK (status IN ('active', 'untested', 'error', 'disabled')),
  last_tested_at        timestamptz,
  last_error            text,
  consecutive_failures  integer NOT NULL DEFAULT 0,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_tenant_integrations_account_provider UNIQUE (account_id, provider_type)
);

CREATE INDEX IF NOT EXISTS idx_tenant_integrations_account_provider
  ON public.tenant_integrations (account_id, provider_type);

CREATE INDEX IF NOT EXISTS idx_tenant_integrations_status
  ON public.tenant_integrations (account_id, status);

DROP TRIGGER IF EXISTS set_updated_at ON public.tenant_integrations;
CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.tenant_integrations
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Habilitar Row-Level Security
ALTER TABLE public.tenant_integrations ENABLE ROW LEVEL SECURITY;

-- Política de Leitura: Membros da conta (ou platform members)
DROP POLICY IF EXISTS tenant_integrations_select ON public.tenant_integrations;
CREATE POLICY tenant_integrations_select ON public.tenant_integrations FOR SELECT
  USING (
    is_account_member(account_id)
    OR (SELECT is_platform_member('mega_admin'))
  );

-- Política de Inserção: apenas admin/owner da conta (ou platform members)
DROP POLICY IF EXISTS tenant_integrations_insert ON public.tenant_integrations;
CREATE POLICY tenant_integrations_insert ON public.tenant_integrations FOR INSERT
  WITH CHECK (
    is_account_member(account_id, 'admin')
    OR (SELECT is_platform_member('mega_admin'))
  );

-- Política de Atualização: apenas admin/owner da conta (ou platform members)
DROP POLICY IF EXISTS tenant_integrations_update ON public.tenant_integrations;
CREATE POLICY tenant_integrations_update ON public.tenant_integrations FOR UPDATE
  USING (
    is_account_member(account_id, 'admin')
    OR (SELECT is_platform_member('mega_admin'))
  );

-- Política de Exclusão: apenas admin/owner da conta (ou platform members)
DROP POLICY IF EXISTS tenant_integrations_delete ON public.tenant_integrations;
CREATE POLICY tenant_integrations_delete ON public.tenant_integrations FOR DELETE
  USING (
    is_account_member(account_id, 'admin')
    OR (SELECT is_platform_member('mega_admin'))
  );
