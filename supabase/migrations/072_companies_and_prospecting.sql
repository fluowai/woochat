-- ============================================================
-- 072_companies_and_prospecting.sql
--
-- Woodesk / WooChat — Módulo de Prospecção Ativa B2B & Empresas
-- Armazena dados cadastrais de pessoas jurídicas (Receita Federal),
-- quadro societário (QSA), listas de prospecção e leads capturados
-- via Google Places / Maps, consultas CNPJ e importações XLSX.
--
-- Idempotente, não-destrutiva e com RLS restrito.
-- ============================================================

-- 1. Tabela de Empresas (Pessoas Jurídicas)
CREATE TABLE IF NOT EXISTS public.companies (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id            uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  cnpj                  text,
  razao_social          text NOT NULL,
  nome_fantasia         text,
  cnae_principal        text,
  cnae_principal_desc   text,
  cnaes_secundarios     jsonb NOT NULL DEFAULT '[]'::jsonb,
  natureza_juridica     text,
  porte                 text,
  situacao_cadastral    text DEFAULT 'ATIVA',
  data_abertura         date,
  capital_social        numeric(15, 2) DEFAULT 0,
  logradouro            text,
  numero                text,
  complemento           text,
  bairro                text,
  municipio             text,
  uf                    text,
  cep                   text,
  telefone              text,
  email                 text,
  website               text,
  qsa                   jsonb NOT NULL DEFAULT '[]'::jsonb,
  website_scraped_data  jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_companies_account_cnpj UNIQUE (account_id, cnpj)
);

CREATE INDEX IF NOT EXISTS idx_companies_account_id ON public.companies (account_id);
CREATE INDEX IF NOT EXISTS idx_companies_cnpj ON public.companies (account_id, cnpj);
CREATE INDEX IF NOT EXISTS idx_companies_uf_municipio ON public.companies (account_id, uf, municipio);

DROP TRIGGER IF EXISTS set_companies_updated_at ON public.companies;
CREATE TRIGGER set_companies_updated_at BEFORE UPDATE ON public.companies
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS companies_select ON public.companies;
CREATE POLICY companies_select ON public.companies FOR SELECT
  USING (
    is_account_member(account_id)
    OR (SELECT is_platform_member('mega_admin'))
  );

DROP POLICY IF EXISTS companies_insert ON public.companies;
CREATE POLICY companies_insert ON public.companies FOR INSERT
  WITH CHECK (
    is_account_member(account_id)
    OR (SELECT is_platform_member('mega_admin'))
  );

DROP POLICY IF EXISTS companies_update ON public.companies;
CREATE POLICY companies_update ON public.companies FOR UPDATE
  USING (
    is_account_member(account_id)
    OR (SELECT is_platform_member('mega_admin'))
  );

DROP POLICY IF EXISTS companies_delete ON public.companies;
CREATE POLICY companies_delete ON public.companies FOR DELETE
  USING (
    is_account_member(account_id, 'admin')
    OR (SELECT is_platform_member('mega_admin'))
  );

-- 2. Tabela de Listas de Prospecção
CREATE TABLE IF NOT EXISTS public.prospecting_lists (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id    uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  name          text NOT NULL,
  description   text,
  filters       jsonb NOT NULL DEFAULT '{}'::jsonb,
  leads_count   integer NOT NULL DEFAULT 0,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_prospecting_lists_account ON public.prospecting_lists (account_id);

DROP TRIGGER IF EXISTS set_prospecting_lists_updated_at ON public.prospecting_lists;
CREATE TRIGGER set_prospecting_lists_updated_at BEFORE UPDATE ON public.prospecting_lists
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE public.prospecting_lists ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS prospecting_lists_select ON public.prospecting_lists;
CREATE POLICY prospecting_lists_select ON public.prospecting_lists FOR SELECT
  USING (is_account_member(account_id) OR (SELECT is_platform_member('mega_admin')));

DROP POLICY IF EXISTS prospecting_lists_insert ON public.prospecting_lists;
CREATE POLICY prospecting_lists_insert ON public.prospecting_lists FOR INSERT
  WITH CHECK (is_account_member(account_id) OR (SELECT is_platform_member('mega_admin')));

DROP POLICY IF EXISTS prospecting_lists_update ON public.prospecting_lists;
CREATE POLICY prospecting_lists_update ON public.prospecting_lists FOR UPDATE
  USING (is_account_member(account_id) OR (SELECT is_platform_member('mega_admin')));

DROP POLICY IF EXISTS prospecting_lists_delete ON public.prospecting_lists;
CREATE POLICY prospecting_lists_delete ON public.prospecting_lists FOR DELETE
  USING (is_account_member(account_id, 'admin') OR (SELECT is_platform_member('mega_admin')));

-- 3. Tabela de Leads Prospectados
CREATE TABLE IF NOT EXISTS public.prospecting_leads (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id        uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  list_id           uuid REFERENCES public.prospecting_lists(id) ON DELETE SET NULL,
  company_id        uuid REFERENCES public.companies(id) ON DELETE SET NULL,
  name              text NOT NULL,
  trade_name        text,
  legal_name        text,
  cnpj              text,
  phone             text,
  phone_normalized  text,
  email             text,
  website           text,
  city              text,
  state             text,
  address           text,
  rating            numeric(3, 2),
  source            text NOT NULL DEFAULT 'google_places' CHECK (source IN ('google_places', 'google_search', 'cnpj_lookup', 'csv_import', 'xlsx_import', 'manual')),
  source_metadata   jsonb NOT NULL DEFAULT '{}'::jsonb,
  status            text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'enriched', 'qualified', 'disqualified', 'converted_to_crm', 'archived')),
  score             integer DEFAULT NULL,
  score_tier        text DEFAULT NULL CHECK (score_tier IN ('A', 'B', 'C', NULL)),
  score_reason      text DEFAULT NULL,
  tags              text[] NOT NULL DEFAULT '{}'::text[],
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_prospecting_leads_account_status
  ON public.prospecting_leads (account_id, status);

CREATE INDEX IF NOT EXISTS idx_prospecting_leads_phone
  ON public.prospecting_leads (account_id, phone_normalized);

CREATE INDEX IF NOT EXISTS idx_prospecting_leads_cnpj
  ON public.prospecting_leads (account_id, cnpj);

DROP TRIGGER IF EXISTS set_prospecting_leads_updated_at ON public.prospecting_leads;
CREATE TRIGGER set_prospecting_leads_updated_at BEFORE UPDATE ON public.prospecting_leads
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE public.prospecting_leads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS prospecting_leads_select ON public.prospecting_leads;
CREATE POLICY prospecting_leads_select ON public.prospecting_leads FOR SELECT
  USING (is_account_member(account_id) OR (SELECT is_platform_member('mega_admin')));

DROP POLICY IF EXISTS prospecting_leads_insert ON public.prospecting_leads;
CREATE POLICY prospecting_leads_insert ON public.prospecting_leads FOR INSERT
  WITH CHECK (is_account_member(account_id) OR (SELECT is_platform_member('mega_admin')));

DROP POLICY IF EXISTS prospecting_leads_update ON public.prospecting_leads;
CREATE POLICY prospecting_leads_update ON public.prospecting_leads FOR UPDATE
  USING (is_account_member(account_id) OR (SELECT is_platform_member('mega_admin')));

DROP POLICY IF EXISTS prospecting_leads_delete ON public.prospecting_leads;
CREATE POLICY prospecting_leads_delete ON public.prospecting_leads FOR DELETE
  USING (is_account_member(account_id) OR (SELECT is_platform_member('mega_admin')));
