-- ============================================================
-- 084_agent_presets.sql
--
-- Woodesk / WooChat — Presets e Modelos de Agentes de IA por Nicho
-- Permite armazenar agentes pré-configurados por nicho (Negócios Locais,
-- Infoprodutos, Serviços e Customizados) para fácil alternância,
-- customização e geração automatizada via IA.
--
-- Idempotente, não-destrutiva e com RLS restrito.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.ai_agent_presets (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id          uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  name                text NOT NULL,
  niche               text NOT NULL,
  category            text NOT NULL DEFAULT 'custom' CHECK (category IN ('local_business', 'infoproduct', 'custom')),
  description         text,
  avatar_emoji        text NOT NULL DEFAULT '🤖',
  system_prompt       text NOT NULL,
  company_pitch       text,
  objection_playbook  jsonb NOT NULL DEFAULT '[]'::jsonb,
  bant_questions      jsonb NOT NULL DEFAULT '{"budget": true, "authority": true, "need": true, "timeline": true}'::jsonb,
  handoff_rules       jsonb NOT NULL DEFAULT '{"min_bant_score": 70, "auto_offer_meeting": true, "booking_url": ""}'::jsonb,
  sample_messages     jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_favorite         boolean NOT NULL DEFAULT false,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_agent_presets_account ON public.ai_agent_presets(account_id, category);

DROP TRIGGER IF EXISTS set_ai_agent_presets_updated_at ON public.ai_agent_presets;
CREATE TRIGGER set_ai_agent_presets_updated_at BEFORE UPDATE ON public.ai_agent_presets
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE public.ai_agent_presets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS agent_presets_select ON public.ai_agent_presets;
CREATE POLICY agent_presets_select ON public.ai_agent_presets FOR SELECT
  USING (is_account_member(account_id) OR (SELECT is_platform_member('mega_admin')));

DROP POLICY IF EXISTS agent_presets_all ON public.ai_agent_presets;
CREATE POLICY agent_presets_all ON public.ai_agent_presets FOR ALL
  USING (is_account_member(account_id, 'admin') OR (SELECT is_platform_member('mega_admin')));
