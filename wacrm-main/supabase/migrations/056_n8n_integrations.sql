-- ============================================================
-- 056_n8n_integrations.sql — Native n8n integration
--
-- Lets each account connect ITS OWN n8n instance (URL + API key) and
-- subscribe the workflows it cares about to CRM events. This is the
-- first-class version of what `docs/integrations/n8n.md` used to
-- describe as a manual exercise: point n8n at a Woodesk webhook by
-- hand. Now the account registers its instance once, picks workflows
-- from a live list, and Woodesk dispatches CRM events straight to the
-- matching n8n workflow webhooks.
--
-- Design notes
--   - Account-scoped, never user-scoped (same as `webhook_endpoints`).
--     ONE connection per account (`n8n_connections.account_id` is
--     UNIQUE): the "each client registers its own url and password"
--     requirement. `created_by` records who registered it (audit);
--     ON DELETE SET NULL so removing a teammate doesn't drop the
--     integration.
--   - `api_key_enc` is the n8n API key. It is a bearer credential
--     that WE present to the customer's instance, so — exactly like
--     `webhook_endpoints.secret` and `ai_configs.api_key` — we need
--     the plaintext at call time and therefore store it
--     AES-256-GCM-encrypted at rest (same `encrypt()`/`decrypt()` as
--     `whatsapp_config.access_token`). The plaintext is never
--     returned to the browser; the UI only ever sees a masked tail.
--   - `base_url` is the customer's n8n root (e.g.
--     `https://n8n.suaempresa.com.br`). The API surface is always
--     `<base>/api/v1/...`; the webhook trigger surface is
--     `<base>/webhook/<path>`. Both are derived from this one column.
--   - `n8n_workflows` is the SELECTION: which of the customer's
--     workflows Woodesk may trigger, for which CRM events. The
--     trigger kind is detected from the workflow definition
--     (`src/lib/n8n/client.ts`). n8n's public API has NO
--     "run this workflow" endpoint — a workflow is started by its
--     trigger — so the only externally triggerable kind is a Webhook
--     node, whose path we store in `trigger_path` and POST to
--     (`<base>/webhook/<path>`). Schedule / manual / other kinds are
--     still selectable (the customer sees them and can activate them
--     from n8n) but they are not event-driven from Woodesk.
--   - `events[]` is the subscription filter (free text[], validated in
--     the app layer against `src/lib/n8n/events.ts` — a new event type
--     is a code change, not a migration, mirroring scopes).
--   - `n8n_executions` is the dispatch log: one row per attempt,
--     with the HTTP status, error and duration. It gives the customer
--     (and support) an audit trail of what was pushed to their n8n.
--
-- RLS
--   Settings-class, mirroring `webhook_endpoints`: any member may
--   read the roster; only admin+ may create/update/delete. The
--   dispatch path uses the service-role client (there is no
--   `auth.uid()` in the webhook worker), so RLS is the guard for the
--   dashboard UI.
--
-- Idempotent — safe to run multiple times.
-- ============================================================

-- ------------------------------------------------------------
-- The customer's n8n instance + credentials (one per account).
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS n8n_connections (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id       uuid NOT NULL UNIQUE REFERENCES accounts(id) ON DELETE CASCADE,
  created_by       uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  base_url         text NOT NULL,             -- https://n8n.exemplo.com.br
  webhook_base_url text,                     -- optional override when WEBHOOK_URL != editor URL
  api_key_enc      text NOT NULL,             -- AES-256-GCM-encrypted n8n API key
  is_active        boolean NOT NULL DEFAULT true,
  last_verified_at timestamptz,               -- last successful connectivity check
  last_error       text,                      -- last failure reason (surfaced in the UI)
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS n8n_connections_account_id_idx
  ON n8n_connections (account_id);

ALTER TABLE n8n_connections ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS n8n_connections_select ON n8n_connections;
CREATE POLICY n8n_connections_select ON n8n_connections FOR SELECT
  USING (is_account_member(account_id));

DROP POLICY IF EXISTS n8n_connections_insert ON n8n_connections;
CREATE POLICY n8n_connections_insert ON n8n_connections FOR INSERT
  WITH CHECK (is_account_member(account_id, 'admin'));

DROP POLICY IF EXISTS n8n_connections_update ON n8n_connections;
CREATE POLICY n8n_connections_update ON n8n_connections FOR UPDATE
  USING (is_account_member(account_id, 'admin'));

DROP POLICY IF EXISTS n8n_connections_delete ON n8n_connections;
CREATE POLICY n8n_connections_delete ON n8n_connections FOR DELETE
  USING (is_account_member(account_id, 'admin'));

DROP TRIGGER IF EXISTS set_updated_at ON n8n_connections;
CREATE TRIGGER set_updated_at BEFORE UPDATE ON n8n_connections
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ------------------------------------------------------------
-- The selected workflows.
--
-- `workflow_id` is the customer's own n8n workflow id (n8n's string
-- id, e.g. "1a2B3cD4E5f6G"), NOT a Woodesk id — the customer
-- recognises it, and it is what the public API is called with.
-- Uniqueness is per account: two accounts may select the same
-- workflow id on their own instances.
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS n8n_workflows (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id        uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  connection_id     uuid REFERENCES n8n_connections(id) ON DELETE CASCADE,
  created_by        uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  workflow_id       text NOT NULL,             -- id of the workflow in the customer's n8n
  name              text NOT NULL,
  is_active         boolean NOT NULL DEFAULT false, -- active IN n8n (not our subscription flag)
  trigger_type      text NOT NULL DEFAULT 'other'
                      CHECK (trigger_type IN ('webhook', 'schedule', 'manual', 'other')),
  trigger_path      text,                      -- webhook path (trigger_type = 'webhook')
  trigger_method    text NOT NULL DEFAULT 'POST'
                      CHECK (trigger_method IN ('GET', 'POST')),
  webhook_header_name  text,                  -- optional custom header for the webhook
  webhook_header_value_enc text,              -- AES-256-GCM-encrypted value of that header
  events            text[] NOT NULL DEFAULT '{}', -- CRM events this workflow reacts to
  is_enabled        boolean NOT NULL DEFAULT true, -- our subscription flag
  last_triggered_at timestamptz,
  trigger_count     integer NOT NULL DEFAULT 0,
  failure_count     integer NOT NULL DEFAULT 0, -- consecutive failures; reset to 0 on success
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT n8n_workflows_unique_workflow UNIQUE (account_id, workflow_id)
);

CREATE INDEX IF NOT EXISTS n8n_workflows_account_id_idx
  ON n8n_workflows (account_id);

ALTER TABLE n8n_workflows ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS n8n_workflows_select ON n8n_workflows;
CREATE POLICY n8n_workflows_select ON n8n_workflows FOR SELECT
  USING (is_account_member(account_id));

DROP POLICY IF EXISTS n8n_workflows_insert ON n8n_workflows;
CREATE POLICY n8n_workflows_insert ON n8n_workflows FOR INSERT
  WITH CHECK (is_account_member(account_id, 'admin'));

DROP POLICY IF EXISTS n8n_workflows_update ON n8n_workflows;
CREATE POLICY n8n_workflows_update ON n8n_workflows FOR UPDATE
  USING (is_account_member(account_id, 'admin'));

DROP POLICY IF EXISTS n8n_workflows_delete ON n8n_workflows;
CREATE POLICY n8n_workflows_delete ON n8n_workflows FOR DELETE
  USING (is_account_member(account_id, 'admin'));

DROP TRIGGER IF EXISTS set_updated_at ON n8n_workflows;
CREATE TRIGGER set_updated_at BEFORE UPDATE ON n8n_workflows
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ------------------------------------------------------------
-- Dispatch log — one row per attempt to push an event to n8n.
--
-- `workflow_ref` is ON DELETE SET NULL, not CASCADE: deleting a
-- selection must not erase the audit trail of what was already
-- delivered to the customer's instance. The customer's own workflow id
-- is kept in `workflow_id` for the same reason.
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS n8n_executions (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id   uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  workflow_ref uuid REFERENCES n8n_workflows(id) ON DELETE SET NULL,
  workflow_id  text NOT NULL,             -- kept even if the selection is deleted
  event        text,                      -- CRM event that triggered it (null for manual runs)
  status       text NOT NULL CHECK (status IN ('success', 'failed')),
  status_code  integer,
  error        text,
  duration_ms  integer,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS n8n_executions_account_id_idx
  ON n8n_executions (account_id, created_at DESC);

ALTER TABLE n8n_executions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS n8n_executions_select ON n8n_executions;
CREATE POLICY n8n_executions_select ON n8n_executions FOR SELECT
  USING (is_account_member(account_id));

-- The log is written by the dispatcher (service role). No member-side
-- insert/update/delete: an execution record is an audit fact, not an
-- editable object.
DROP POLICY IF EXISTS n8n_executions_insert ON n8n_executions;
DROP POLICY IF EXISTS n8n_executions_update ON n8n_executions;
DROP POLICY IF EXISTS n8n_executions_delete ON n8n_executions;

-- ============================================================
-- Atomic trigger counters.
--
-- The dispatcher records the outcome through this function rather than
-- a read-modify-write: two dispatches to the same workflow can run
-- concurrently (e.g. conversation.created + message.received for one
-- inbound message), and a client-side `count = count + 1` would lose
-- increments. The increment, the failure counter and the
-- `last_triggered_at` stamp happen in one UPDATE.
-- ============================================================
CREATE OR REPLACE FUNCTION public.record_n8n_trigger(
  workflow_ref uuid,
  success boolean
)
RETURNS void AS $$
  UPDATE n8n_workflows
  SET trigger_count = trigger_count + 1,
      failure_count = CASE WHEN success THEN 0 ELSE failure_count + 1 END,
      last_triggered_at = now()
  WHERE id = workflow_ref;
$$ LANGUAGE sql SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.record_n8n_trigger(uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_n8n_trigger(uuid, boolean) TO service_role;
