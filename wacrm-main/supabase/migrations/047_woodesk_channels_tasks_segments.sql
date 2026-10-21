-- ============================================================
-- 047_woodesk_channels_tasks_segments
--
-- Woodesk Comercial — first additive slice of the pilot:
--   * accounts.segment        — which sales vertical seeds the funnel
--   * whatsapp_config.provider— connector id (only 'meta' is live)
--   * whatsapp_channels       — N numbers per account (future-facing)
--   * tasks                   — follow-up tasks / reminders
--   * deal_events             — immutable deal history (stage changes)
--   * deals.{origin,loss_reason,lost_at,next_action_at}
--
-- Everything here is ADDITIVE and idempotent. `whatsapp_config` keeps
-- working untouched; `whatsapp_channels` is backfilled 1:1 and only
-- becomes authoritative in a later migration. No existing row,
-- policy, grant or column is dropped.
--
-- RLS mirrors migration 017: viewer = read, agent = operational
-- writes, admin = settings-class, all via is_account_member().
-- ============================================================

-- ============================================================
-- accounts.segment — sales vertical
-- ============================================================
ALTER TABLE accounts
  ADD COLUMN IF NOT EXISTS segment TEXT NOT NULL DEFAULT 'generico';

ALTER TABLE accounts
  DROP CONSTRAINT IF EXISTS accounts_segment_check;
ALTER TABLE accounts
  ADD CONSTRAINT accounts_segment_check
  CHECK (segment IN ('imobiliarias', 'home_care', 'servicos', 'generico'));

-- ============================================================
-- whatsapp_config.provider — connector id (meta | evolution | wuzapi)
-- ============================================================
ALTER TABLE whatsapp_config
  ADD COLUMN IF NOT EXISTS provider TEXT NOT NULL DEFAULT 'meta';

ALTER TABLE whatsapp_config
  DROP CONSTRAINT IF EXISTS whatsapp_config_provider_check;
ALTER TABLE whatsapp_config
  ADD CONSTRAINT whatsapp_config_provider_check
  CHECK (provider IN ('meta', 'evolution', 'wuzapi'));

-- ============================================================
-- whatsapp_channels — multiple numbers per account
-- ============================================================
CREATE TABLE IF NOT EXISTS whatsapp_channels (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  -- Stable identifier/sender-of-record for audit; not used for tenancy.
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  provider TEXT NOT NULL DEFAULT 'meta'
    CHECK (provider IN ('meta', 'evolution', 'wuzapi')),
  name TEXT NOT NULL DEFAULT 'WhatsApp',
  phone_number_id TEXT,
  waba_id TEXT,
  -- Encrypted at rest (AES-256-GCM, see whatsapp/encryption.ts).
  access_token TEXT,
  verify_token TEXT,
  connection_state TEXT NOT NULL DEFAULT 'disconnected'
    CHECK (connection_state IN ('connected', 'disconnected', 'error')),
  last_error TEXT,
  mirror_inbound_media BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_whatsapp_channels_account
  ON whatsapp_channels(account_id);

-- The inbound webhook resolves a channel by phone_number_id, so it must
-- be globally unique when set (partial index allows NULL for channels
-- that are not yet paired).
CREATE UNIQUE INDEX IF NOT EXISTS idx_whatsapp_channels_phone_number_id
  ON whatsapp_channels(phone_number_id)
  WHERE phone_number_id IS NOT NULL;

ALTER TABLE whatsapp_channels ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS whatsapp_channels_select ON whatsapp_channels;
DROP POLICY IF EXISTS whatsapp_channels_insert ON whatsapp_channels;
DROP POLICY IF EXISTS whatsapp_channels_update ON whatsapp_channels;
DROP POLICY IF EXISTS whatsapp_channels_delete ON whatsapp_channels;
CREATE POLICY whatsapp_channels_select ON whatsapp_channels
  FOR SELECT USING (is_account_member(account_id));
CREATE POLICY whatsapp_channels_insert ON whatsapp_channels
  FOR INSERT WITH CHECK (is_account_member(account_id, 'admin'));
CREATE POLICY whatsapp_channels_update ON whatsapp_channels
  FOR UPDATE USING (is_account_member(account_id, 'admin'));
CREATE POLICY whatsapp_channels_delete ON whatsapp_channels
  FOR DELETE USING (is_account_member(account_id, 'admin'));

-- Backfill: one channel per existing whatsapp_config, only for accounts
-- that have no channels yet (re-run safe).
INSERT INTO whatsapp_channels (
  account_id, user_id, provider, name, phone_number_id, waba_id,
  access_token, verify_token, connection_state, mirror_inbound_media
)
SELECT
  wc.account_id,
  wc.user_id,
  COALESCE(wc.provider, 'meta'),
  'WhatsApp',
  wc.phone_number_id,
  wc.waba_id,
  wc.access_token,
  wc.verify_token,
  CASE WHEN wc.status = 'connected' THEN 'connected' ELSE 'disconnected' END,
  COALESCE(wc.mirror_inbound_media, TRUE)
FROM whatsapp_config wc
WHERE wc.account_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM whatsapp_channels c WHERE c.account_id = wc.account_id
  );

-- ============================================================
-- tasks — follow-up tasks / reminders
-- ============================================================
CREATE TABLE IF NOT EXISTS tasks (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  assigned_to UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  contact_id UUID REFERENCES contacts(id) ON DELETE CASCADE,
  conversation_id UUID REFERENCES conversations(id) ON DELETE SET NULL,
  deal_id UUID REFERENCES deals(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  notes TEXT,
  due_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'done', 'canceled')),
  priority TEXT NOT NULL DEFAULT 'normal'
    CHECK (priority IN ('low', 'normal', 'high')),
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tasks_account ON tasks(account_id);
CREATE INDEX IF NOT EXISTS idx_tasks_due_at ON tasks(account_id, due_at);
CREATE INDEX IF NOT EXISTS idx_tasks_assigned ON tasks(account_id, assigned_to);
CREATE INDEX IF NOT EXISTS idx_tasks_deal ON tasks(deal_id);
CREATE INDEX IF NOT EXISTS idx_tasks_contact ON tasks(contact_id);

ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tasks_select ON tasks;
DROP POLICY IF EXISTS tasks_insert ON tasks;
DROP POLICY IF EXISTS tasks_update ON tasks;
DROP POLICY IF EXISTS tasks_delete ON tasks;
CREATE POLICY tasks_select ON tasks
  FOR SELECT USING (is_account_member(account_id));
CREATE POLICY tasks_insert ON tasks
  FOR INSERT WITH CHECK (is_account_member(account_id, 'agent'));
CREATE POLICY tasks_update ON tasks
  FOR UPDATE USING (is_account_member(account_id, 'agent'));
CREATE POLICY tasks_delete ON tasks
  FOR DELETE USING (is_account_member(account_id, 'agent'));

-- ============================================================
-- deal_events — immutable deal history (stage changes + lifecycle)
-- ============================================================
CREATE TABLE IF NOT EXISTS deal_events (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  deal_id UUID NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  actor_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL,
  from_stage_id UUID REFERENCES pipeline_stages(id) ON DELETE SET NULL,
  to_stage_id UUID REFERENCES pipeline_stages(id) ON DELETE SET NULL,
  metadata JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_deal_events_deal
  ON deal_events(deal_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_deal_events_account
  ON deal_events(account_id);

ALTER TABLE deal_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS deal_events_select ON deal_events;
DROP POLICY IF EXISTS deal_events_insert ON deal_events;
CREATE POLICY deal_events_select ON deal_events
  FOR SELECT USING (is_account_member(account_id));
CREATE POLICY deal_events_insert ON deal_events
  FOR INSERT WITH CHECK (is_account_member(account_id, 'agent'));

-- ============================================================
-- deals — funnel attributes for the commercial segment
-- ============================================================
ALTER TABLE deals
  ADD COLUMN IF NOT EXISTS origin TEXT;
ALTER TABLE deals
  ADD COLUMN IF NOT EXISTS loss_reason TEXT;
ALTER TABLE deals
  ADD COLUMN IF NOT EXISTS lost_at TIMESTAMPTZ;
ALTER TABLE deals
  ADD COLUMN IF NOT EXISTS next_action_at TIMESTAMPTZ;

-- ============================================================
-- updated_at triggers (reuse update_updated_at_column from 001)
-- ============================================================
DROP TRIGGER IF EXISTS set_updated_at ON whatsapp_channels;
CREATE TRIGGER set_updated_at BEFORE UPDATE ON whatsapp_channels
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS set_updated_at ON tasks;
CREATE TRIGGER set_updated_at BEFORE UPDATE ON tasks
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================================
-- Realtime for tasks (UI live updates), idempotent
-- ============================================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'tasks'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE tasks;
  END IF;
END $$;
