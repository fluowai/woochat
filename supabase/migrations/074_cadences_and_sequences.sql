-- ============================================================
-- 074_cadences_and_sequences.sql
--
-- Woodesk / WooChat — Motor de Cadências Multicanal
-- Suporta fluxos de prospecção e nutrição multicanal:
-- WhatsApp, E-mail, Tarefa Manual, Ligação Telefônica e LinkedIn.
-- Inclui controle de atrasos (dias/horas), stop-on-reply,
-- limites diários de envio, horários comerciais e personalização por IA.
--
-- Idempotente, não-destrutiva e com RLS restrito.
-- ============================================================

-- 1. Tabela Principal de Cadências
CREATE TABLE IF NOT EXISTS public.cadences (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id          uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  name                text NOT NULL,
  description         text,
  is_active           boolean NOT NULL DEFAULT true,
  settings            jsonb NOT NULL DEFAULT '{
    "daily_limit": 50,
    "stop_on_reply": true,
    "business_hours_start": "08:00",
    "business_hours_end": "18:00",
    "send_weekends": false
  }'::jsonb,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cadences_account ON public.cadences(account_id, is_active);

DROP TRIGGER IF EXISTS set_cadences_updated_at ON public.cadences;
CREATE TRIGGER set_cadences_updated_at BEFORE UPDATE ON public.cadences
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE public.cadences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS cadences_select ON public.cadences;
CREATE POLICY cadences_select ON public.cadences FOR SELECT
  USING (is_account_member(account_id) OR (SELECT is_platform_member('mega_admin')));

DROP POLICY IF EXISTS cadences_insert ON public.cadences;
CREATE POLICY cadences_insert ON public.cadences FOR INSERT
  WITH CHECK (is_account_member(account_id, 'admin') OR (SELECT is_platform_member('mega_admin')));

DROP POLICY IF EXISTS cadences_update ON public.cadences;
CREATE POLICY cadences_update ON public.cadences FOR UPDATE
  USING (is_account_member(account_id, 'admin') OR (SELECT is_platform_member('mega_admin')));

DROP POLICY IF EXISTS cadences_delete ON public.cadences;
CREATE POLICY cadences_delete ON public.cadences FOR DELETE
  USING (is_account_member(account_id, 'admin') OR (SELECT is_platform_member('mega_admin')));

-- 2. Passos / Etapas da Cadência
CREATE TABLE IF NOT EXISTS public.cadence_steps (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cadence_id          uuid NOT NULL REFERENCES public.cadences(id) ON DELETE CASCADE,
  step_order          integer NOT NULL,
  channel             text NOT NULL CHECK (channel IN ('whatsapp', 'email', 'task', 'call', 'linkedin')),
  step_type           text NOT NULL DEFAULT 'automated_message' CHECK (step_type IN ('automated_message', 'manual_task')),
  delay_days          integer NOT NULL DEFAULT 0 CHECK (delay_days >= 0),
  delay_hours         integer NOT NULL DEFAULT 0 CHECK (delay_hours >= 0),
  template_subject    text,
  template_body       text NOT NULL,
  ai_personalize      boolean NOT NULL DEFAULT false,
  ai_prompt           text,
  created_at          timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_cadence_step_order UNIQUE (cadence_id, step_order)
);

CREATE INDEX IF NOT EXISTS idx_cadence_steps_cadence ON public.cadence_steps(cadence_id, step_order);

ALTER TABLE public.cadence_steps ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS cadence_steps_select ON public.cadence_steps;
CREATE POLICY cadence_steps_select ON public.cadence_steps FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.cadences c
      WHERE c.id = cadence_steps.cadence_id
        AND (is_account_member(c.account_id) OR (SELECT is_platform_member('mega_admin')))
    )
  );

DROP POLICY IF EXISTS cadence_steps_all ON public.cadence_steps;
CREATE POLICY cadence_steps_all ON public.cadence_steps FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.cadences c
      WHERE c.id = cadence_steps.cadence_id
        AND (is_account_member(c.account_id, 'admin') OR (SELECT is_platform_member('mega_admin')))
    )
  );

-- 3. Matrículas de Leads / Contatos nas Cadências
CREATE TABLE IF NOT EXISTS public.cadence_enrollments (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cadence_id          uuid NOT NULL REFERENCES public.cadences(id) ON DELETE CASCADE,
  account_id          uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  lead_id             uuid REFERENCES public.prospecting_leads(id) ON DELETE SET NULL,
  contact_id          uuid REFERENCES public.contacts(id) ON DELETE SET NULL,
  status              text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'completed', 'replied', 'bounced', 'unsubscribed')),
  current_step_order  integer NOT NULL DEFAULT 1,
  next_step_at        timestamptz NOT NULL DEFAULT now(),
  last_contacted_at   timestamptz,
  enrolled_at         timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cadence_enrollments_next ON public.cadence_enrollments(account_id, status, next_step_at);
CREATE INDEX IF NOT EXISTS idx_cadence_enrollments_lead ON public.cadence_enrollments(lead_id);
CREATE INDEX IF NOT EXISTS idx_cadence_enrollments_contact ON public.cadence_enrollments(contact_id);

DROP TRIGGER IF EXISTS set_cadence_enrollments_updated_at ON public.cadence_enrollments;
CREATE TRIGGER set_cadence_enrollments_updated_at BEFORE UPDATE ON public.cadence_enrollments
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE public.cadence_enrollments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS cadence_enrollments_select ON public.cadence_enrollments;
CREATE POLICY cadence_enrollments_select ON public.cadence_enrollments FOR SELECT
  USING (is_account_member(account_id) OR (SELECT is_platform_member('mega_admin')));

DROP POLICY IF EXISTS cadence_enrollments_all ON public.cadence_enrollments;
CREATE POLICY cadence_enrollments_all ON public.cadence_enrollments FOR ALL
  USING (is_account_member(account_id, 'admin') OR (SELECT is_platform_member('mega_admin')));

-- 4. Histórico de Execuções e Auditoria de Disparos
CREATE TABLE IF NOT EXISTS public.cadence_logs (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id          uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  enrollment_id       uuid NOT NULL REFERENCES public.cadence_enrollments(id) ON DELETE CASCADE,
  cadence_id          uuid NOT NULL REFERENCES public.cadences(id) ON DELETE CASCADE,
  step_id             uuid REFERENCES public.cadence_steps(id) ON DELETE SET NULL,
  channel             text NOT NULL,
  status              text NOT NULL CHECK (status IN ('pending', 'sent', 'delivered', 'failed', 'replied', 'skipped')),
  message_rendered    text,
  error_message       text,
  sent_at             timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cadence_logs_enrollment ON public.cadence_logs(enrollment_id, sent_at);
CREATE INDEX IF NOT EXISTS idx_cadence_logs_account ON public.cadence_logs(account_id, sent_at);

ALTER TABLE public.cadence_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS cadence_logs_select ON public.cadence_logs;
CREATE POLICY cadence_logs_select ON public.cadence_logs FOR SELECT
  USING (is_account_member(account_id) OR (SELECT is_platform_member('mega_admin')));

DROP POLICY IF EXISTS cadence_logs_insert ON public.cadence_logs;
CREATE POLICY cadence_logs_insert ON public.cadence_logs FOR INSERT
  WITH CHECK (is_account_member(account_id) OR (SELECT is_platform_member('mega_admin')));
