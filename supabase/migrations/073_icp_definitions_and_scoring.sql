-- ============================================================
-- 073_icp_definitions_and_scoring.sql
--
-- Woodesk / WooChat — Mecanismo de ICP e Lead Scoring com IA (0-100)
-- Permite cadastrar múltiplos perfis de cliente ideal por tenant,
-- ponderar regras determinísticas fiscais com avaliação semântica de IA,
-- e registrar histórico imutável de qualificações de leads.
--
-- Idempotente, não-destrutiva e com RLS restrito.
-- ============================================================

-- 1. Tabela de Definições de ICP (Perfis de Cliente Ideal)
CREATE TABLE IF NOT EXISTS public.icp_definitions (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id              uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  name                    text NOT NULL,
  description             text,
  is_active               boolean NOT NULL DEFAULT true,
  target_cnaes            text[] NOT NULL DEFAULT '{}'::text[],
  excluded_cnaes          text[] NOT NULL DEFAULT '{}'::text[],
  target_states           text[] NOT NULL DEFAULT '{}'::text[],
  target_cities           text[] NOT NULL DEFAULT '{}'::text[],
  target_company_sizes    text[] NOT NULL DEFAULT '{ME,EPP,DEMAIS}'::text[],
  min_capital_social      numeric(15, 2) NOT NULL DEFAULT 0,
  max_capital_social      numeric(15, 2) DEFAULT NULL,
  min_company_age_years   integer NOT NULL DEFAULT 0,
  decision_maker_roles    text[] NOT NULL DEFAULT '{administrador,diretor,presidente,socio}'::text[],
  positive_keywords       text[] NOT NULL DEFAULT '{}'::text[],
  negative_keywords       text[] NOT NULL DEFAULT '{}'::text[],
  weights                 jsonb NOT NULL DEFAULT '{"cnae": 30, "size_and_capital": 25, "location": 15, "ai_semantic": 30}'::jsonb,
  ai_evaluation_prompt    text,
  created_at              timestamptz NOT NULL DEFAULT now(),
  updated_at              timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_icp_definitions_account ON public.icp_definitions (account_id, is_active);

DROP TRIGGER IF EXISTS set_icp_definitions_updated_at ON public.icp_definitions;
CREATE TRIGGER set_icp_definitions_updated_at BEFORE UPDATE ON public.icp_definitions
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE public.icp_definitions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS icp_definitions_select ON public.icp_definitions;
CREATE POLICY icp_definitions_select ON public.icp_definitions FOR SELECT
  USING (is_account_member(account_id) OR (SELECT is_platform_member('mega_admin')));

DROP POLICY IF EXISTS icp_definitions_insert ON public.icp_definitions;
CREATE POLICY icp_definitions_insert ON public.icp_definitions FOR INSERT
  WITH CHECK (is_account_member(account_id, 'admin') OR (SELECT is_platform_member('mega_admin')));

DROP POLICY IF EXISTS icp_definitions_update ON public.icp_definitions;
CREATE POLICY icp_definitions_update ON public.icp_definitions FOR UPDATE
  USING (is_account_member(account_id, 'admin') OR (SELECT is_platform_member('mega_admin')));

DROP POLICY IF EXISTS icp_definitions_delete ON public.icp_definitions;
CREATE POLICY icp_definitions_delete ON public.icp_definitions FOR DELETE
  USING (is_account_member(account_id, 'admin') OR (SELECT is_platform_member('mega_admin')));

-- 2. Tabela de Qualificações de Leads (Histórico de Scoring e Veredito)
CREATE TABLE IF NOT EXISTS public.lead_qualifications (
  id                        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id                uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  lead_id                   uuid NOT NULL REFERENCES public.prospecting_leads(id) ON DELETE CASCADE,
  icp_id                    uuid REFERENCES public.icp_definitions(id) ON DELETE SET NULL,
  score                     integer NOT NULL CHECK (score >= 0 AND score <= 100),
  tier                      text NOT NULL CHECK (tier IN ('A', 'B', 'C')),
  status                    text NOT NULL CHECK (status IN ('qualified', 'in_review', 'disqualified')),
  deterministic_breakdown   jsonb NOT NULL DEFAULT '{}'::jsonb,
  semantic_ai_score         integer DEFAULT 0,
  ai_summary                text,
  ai_verified_facts         text[] NOT NULL DEFAULT '{}'::text[],
  ai_inferences             text[] NOT NULL DEFAULT '{}'::text[],
  evaluated_by              text NOT NULL DEFAULT 'ai_judge',
  created_at                timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lead_qualifications_lead ON public.lead_qualifications (account_id, lead_id);
CREATE INDEX IF NOT EXISTS idx_lead_qualifications_score ON public.lead_qualifications (account_id, score DESC);

ALTER TABLE public.lead_qualifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS lead_qualifications_select ON public.lead_qualifications;
CREATE POLICY lead_qualifications_select ON public.lead_qualifications FOR SELECT
  USING (is_account_member(account_id) OR (SELECT is_platform_member('mega_admin')));

DROP POLICY IF EXISTS lead_qualifications_insert ON public.lead_qualifications;
CREATE POLICY lead_qualifications_insert ON public.lead_qualifications FOR INSERT
  WITH CHECK (is_account_member(account_id) OR (SELECT is_platform_member('mega_admin')));

DROP POLICY IF EXISTS lead_qualifications_delete ON public.lead_qualifications;
CREATE POLICY lead_qualifications_delete ON public.lead_qualifications FOR DELETE
  USING (is_account_member(account_id, 'admin') OR (SELECT is_platform_member('mega_admin')));
