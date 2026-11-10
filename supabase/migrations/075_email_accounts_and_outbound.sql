-- ============================================================
-- 075_email_accounts_and_outbound.sql
--
-- Woodesk / WooChat — E-mail Comercial Outbound & Suppression (LGPD)
-- Registro completo de e-mails enviados e recebidos (threading RFC-5322),
-- além de lista de supressão (opt-out / descadastro / hard-bounce) por tenant.
--
-- Idempotente, não-destrutiva e com RLS restrito.
-- ============================================================

-- 1. Tabela de Mensagens de E-mail Comerciais (Outbound / Inbound)
CREATE TABLE IF NOT EXISTS public.email_messages (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id          uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  lead_id             uuid REFERENCES public.prospecting_leads(id) ON DELETE SET NULL,
  contact_id          uuid REFERENCES public.contacts(id) ON DELETE SET NULL,
  cadence_id          uuid REFERENCES public.cadences(id) ON DELETE SET NULL,
  enrollment_id       uuid REFERENCES public.cadence_enrollments(id) ON DELETE SET NULL,
  rfc_message_id      text,
  in_reply_to         text,
  direction           text NOT NULL CHECK (direction IN ('outbound', 'inbound')),
  from_email          text NOT NULL,
  to_email            text NOT NULL,
  subject             text NOT NULL,
  body_text           text,
  body_html           text,
  status              text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'sent', 'delivered', 'bounced', 'replied', 'failed')),
  error_message       text,
  opened_at           timestamptz,
  replied_at          timestamptz,
  sent_at             timestamptz NOT NULL DEFAULT now(),
  created_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_email_messages_account ON public.email_messages(account_id, sent_at DESC);
CREATE INDEX IF NOT EXISTS idx_email_messages_to ON public.email_messages(account_id, to_email);
CREATE INDEX IF NOT EXISTS idx_email_messages_rfc ON public.email_messages(rfc_message_id);

ALTER TABLE public.email_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS email_messages_select ON public.email_messages;
CREATE POLICY email_messages_select ON public.email_messages FOR SELECT
  USING (is_account_member(account_id) OR (SELECT is_platform_member('mega_admin')));

DROP POLICY IF EXISTS email_messages_insert ON public.email_messages;
CREATE POLICY email_messages_insert ON public.email_messages FOR INSERT
  WITH CHECK (is_account_member(account_id) OR (SELECT is_platform_member('mega_admin')));

DROP POLICY IF EXISTS email_messages_update ON public.email_messages;
CREATE POLICY email_messages_update ON public.email_messages FOR UPDATE
  USING (is_account_member(account_id) OR (SELECT is_platform_member('mega_admin')));

-- 2. Lista de Supressão (Opt-out LGPD / Descadastramento / Hard Bounce)
CREATE TABLE IF NOT EXISTS public.email_suppression_list (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id          uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  email               text NOT NULL,
  reason              text NOT NULL DEFAULT 'opt_out' CHECK (reason IN ('opt_out', 'hard_bounce', 'spam_complaint', 'manual')),
  notes               text,
  created_at          timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_email_suppression_account_email
  ON public.email_suppression_list(account_id, lower(email));

ALTER TABLE public.email_suppression_list ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS email_suppression_select ON public.email_suppression_list;
CREATE POLICY email_suppression_select ON public.email_suppression_list FOR SELECT
  USING (is_account_member(account_id) OR (SELECT is_platform_member('mega_admin')));

DROP POLICY IF EXISTS email_suppression_all ON public.email_suppression_list;
CREATE POLICY email_suppression_all ON public.email_suppression_list FOR ALL
  USING (is_account_member(account_id) OR (SELECT is_platform_member('mega_admin')));
