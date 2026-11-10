-- ============================================================
-- 076_sdr_agent_and_calendar.sql
--
-- Woodesk / WooChat — Agente SDR B2B (BANT) & Agendamento de Reuniões
-- Suporta configuração de Playbook SDR, qualificação contínua de BANT
-- em conversas WhatsApp/E-mail, handoff inteligente para closer humano
-- e registro nativo + integrado (Google Calendar / Cal.com) de reuniões.
--
-- Idempotente, não-destrutiva e com RLS restrito.
-- ============================================================

-- 1. Configuração do Agente SDR por Tenant
CREATE TABLE IF NOT EXISTS public.sdr_configurations (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id          uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  is_active           boolean NOT NULL DEFAULT false,
  agent_name          text NOT NULL DEFAULT 'Agente SDR Wootech',
  company_pitch       text,
  bant_questions      jsonb NOT NULL DEFAULT '{"budget": true, "authority": true, "need": true, "timeline": true}'::jsonb,
  objection_playbook  jsonb NOT NULL DEFAULT '[]'::jsonb,
  handoff_rules       jsonb NOT NULL DEFAULT '{"min_bant_score": 70, "auto_offer_meeting": true, "booking_url": ""}'::jsonb,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_sdr_config_account UNIQUE (account_id)
);

DROP TRIGGER IF EXISTS set_sdr_configurations_updated_at ON public.sdr_configurations;
CREATE TRIGGER set_sdr_configurations_updated_at BEFORE UPDATE ON public.sdr_configurations
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE public.sdr_configurations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS sdr_config_select ON public.sdr_configurations;
CREATE POLICY sdr_config_select ON public.sdr_configurations FOR SELECT
  USING (is_account_member(account_id) OR (SELECT is_platform_member('mega_admin')));

DROP POLICY IF EXISTS sdr_config_all ON public.sdr_configurations;
CREATE POLICY sdr_config_all ON public.sdr_configurations FOR ALL
  USING (is_account_member(account_id, 'admin') OR (SELECT is_platform_member('mega_admin')));

-- 2. Estado de Qualificação BANT em Conversas SDR
CREATE TABLE IF NOT EXISTS public.sdr_qualifications (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id            uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  conversation_id       uuid REFERENCES public.conversations(id) ON DELETE CASCADE,
  contact_id            uuid REFERENCES public.contacts(id) ON DELETE SET NULL,
  lead_id               uuid REFERENCES public.prospecting_leads(id) ON DELETE SET NULL,
  budget_status         text NOT NULL DEFAULT 'unknown',
  authority_status      text NOT NULL DEFAULT 'unknown',
  need_summary          text,
  timeline_status       text NOT NULL DEFAULT 'unknown',
  bant_score            integer NOT NULL DEFAULT 0 CHECK (bant_score >= 0 AND bant_score <= 100),
  stage                 text NOT NULL DEFAULT 'discovery' CHECK (stage IN ('discovery', 'qualifying', 'objection_handling', 'scheduling', 'handed_off', 'disqualified')),
  handoff_reason        text,
  updated_at            timestamptz NOT NULL DEFAULT now(),
  created_at            timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sdr_qual_account ON public.sdr_qualifications(account_id, stage);
CREATE INDEX IF NOT EXISTS idx_sdr_qual_conv ON public.sdr_qualifications(conversation_id);

DROP TRIGGER IF EXISTS set_sdr_qualifications_updated_at ON public.sdr_qualifications;
CREATE TRIGGER set_sdr_qualifications_updated_at BEFORE UPDATE ON public.sdr_qualifications
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE public.sdr_qualifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS sdr_qual_select ON public.sdr_qualifications;
CREATE POLICY sdr_qual_select ON public.sdr_qualifications FOR SELECT
  USING (is_account_member(account_id) OR (SELECT is_platform_member('mega_admin')));

DROP POLICY IF EXISTS sdr_qual_all ON public.sdr_qualifications;
CREATE POLICY sdr_qual_all ON public.sdr_qualifications FOR ALL
  USING (is_account_member(account_id) OR (SELECT is_platform_member('mega_admin')));

-- 3. Agendamento de Reuniões Comerciais (Calendário Integrado)
CREATE TABLE IF NOT EXISTS public.meetings (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id          uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  contact_id          uuid REFERENCES public.contacts(id) ON DELETE SET NULL,
  lead_id             uuid REFERENCES public.prospecting_leads(id) ON DELETE SET NULL,
  deal_id             uuid REFERENCES public.deals(id) ON DELETE SET NULL,
  assigned_user_id    uuid,
  title               text NOT NULL,
  scheduled_start     timestamptz NOT NULL,
  scheduled_end       timestamptz NOT NULL,
  meeting_url         text,
  provider            text NOT NULL DEFAULT 'internal' CHECK (provider IN ('internal', 'google_calendar', 'cal_com', 'calendly')),
  external_event_id   text,
  status              text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'completed', 'cancelled', 'no_show')),
  notes               text,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_meetings_account ON public.meetings(account_id, scheduled_start);

DROP TRIGGER IF EXISTS set_meetings_updated_at ON public.meetings;
CREATE TRIGGER set_meetings_updated_at BEFORE UPDATE ON public.meetings
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE public.meetings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS meetings_select ON public.meetings;
CREATE POLICY meetings_select ON public.meetings FOR SELECT
  USING (is_account_member(account_id) OR (SELECT is_platform_member('mega_admin')));

DROP POLICY IF EXISTS meetings_all ON public.meetings;
CREATE POLICY meetings_all ON public.meetings FOR ALL
  USING (is_account_member(account_id) OR (SELECT is_platform_member('mega_admin')));
