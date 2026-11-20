-- Migration 086: Woodesk Automation Engine Integration (ChatbotX Unlocked Engine)
-- Permite conectar o WACRM ao motor de automação e fluxos visuais Woodesk Engine.

CREATE TABLE IF NOT EXISTS woodesk_engine_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE UNIQUE,
  engine_url TEXT NOT NULL DEFAULT 'http://localhost:3123',
  api_token TEXT,
  workspace_id TEXT,
  webhook_secret TEXT,
  is_enabled BOOLEAN NOT NULL DEFAULT true,
  sso_secret TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS woodesk_flow_bindings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  event_match_value TEXT,
  flow_id TEXT NOT NULL,
  flow_name TEXT,
  inbound_webhook_token TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS woodesk_engine_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  direction TEXT NOT NULL CHECK (direction IN ('outbound_to_engine', 'inbound_from_engine')),
  event_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'success',
  payload JSONB,
  response JSONB,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_woodesk_configs_account ON woodesk_engine_configs(account_id);
CREATE INDEX IF NOT EXISTS idx_woodesk_bindings_account ON woodesk_flow_bindings(account_id);
CREATE INDEX IF NOT EXISTS idx_woodesk_bindings_event ON woodesk_flow_bindings(event_type, is_active);
CREATE INDEX IF NOT EXISTS idx_woodesk_logs_account_created ON woodesk_engine_logs(account_id, created_at DESC);

ALTER TABLE woodesk_engine_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE woodesk_flow_bindings ENABLE ROW LEVEL SECURITY;
ALTER TABLE woodesk_engine_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can manage their account woodesk configs" ON woodesk_engine_configs;
CREATE POLICY "Users can manage their account woodesk configs"
  ON woodesk_engine_configs
  FOR ALL
  USING (is_account_member(account_id));

DROP POLICY IF EXISTS "Users can manage their account flow bindings" ON woodesk_flow_bindings;
CREATE POLICY "Users can manage their account flow bindings"
  ON woodesk_flow_bindings
  FOR ALL
  USING (is_account_member(account_id));

DROP POLICY IF EXISTS "Users can view their account engine logs" ON woodesk_engine_logs;
CREATE POLICY "Users can view their account engine logs"
  ON woodesk_engine_logs
  FOR ALL
  USING (is_account_member(account_id));
