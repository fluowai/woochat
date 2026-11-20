-- Migration 087: Flow Form Sessions for Micro-Flows Webview (WAHA + Meta)
-- Permite criação de formulários webview com expiração e sincronização de fluxo.

CREATE TABLE IF NOT EXISTS flow_form_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token TEXT UNIQUE NOT NULL,
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  flow_id UUID REFERENCES flows(id) ON DELETE CASCADE,
  flow_run_id UUID REFERENCES flow_runs(id) ON DELETE CASCADE,
  node_key TEXT NOT NULL,
  contact_id UUID REFERENCES contacts(id) ON DELETE CASCADE,
  conversation_id UUID REFERENCES conversations(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT 'Formulário de Atendimento',
  description TEXT,
  submit_label TEXT NOT NULL DEFAULT 'Enviar Informações',
  schema JSONB NOT NULL DEFAULT '[]'::jsonb,
  answers JSONB DEFAULT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'submitted', 'expired')),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '24 hours'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  submitted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_flow_form_sessions_token ON flow_form_sessions(token);
CREATE INDEX IF NOT EXISTS idx_flow_form_sessions_run ON flow_form_sessions(flow_run_id);
CREATE INDEX IF NOT EXISTS idx_flow_form_sessions_account ON flow_form_sessions(account_id);

ALTER TABLE flow_form_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "account_members_manage_form_sessions" ON flow_form_sessions;
CREATE POLICY "account_members_manage_form_sessions" ON flow_form_sessions
  FOR ALL TO authenticated
  USING (is_account_member(account_id))
  WITH CHECK (is_account_member(account_id));
