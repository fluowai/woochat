-- ============================================================
-- 062_round_robin_sla.sql
--
-- Woodesk Comercial / WooChat — Lead Routing (Round-Robin) & Inbox SLA
--
-- 1. Accounts:
--    - routing_settings JSONB: stores round-robin and SLA configuration
--    - last_round_robin_agent_id UUID: stores the last agent that received a lead
--
-- 2. Conversations:
--    - waiting_since TIMESTAMPTZ: timestamp when customer began waiting for reply
--    - first_response_at TIMESTAMPTZ: timestamp of first agent reply
--    - first_response_time_seconds INTEGER: elapsed seconds until first response
--    - sla_status TEXT: 'ok', 'warning', 'breached'
--
-- 3. Deals:
--    - assigned_agent_id UUID: assigned salesperson from round-robin or manual
--
-- 4. RPCs:
--    - Update bump_conversation_on_inbound to set waiting_since
--    - Atomic assign_next_round_robin_agent function
--
-- Non-destructive, additive, and idempotent.
-- ============================================================

-- 1. Extend accounts table
ALTER TABLE accounts
  ADD COLUMN IF NOT EXISTS routing_settings JSONB DEFAULT '{
    "round_robin_enabled": true,
    "round_robin_only_online": true,
    "sla_first_response_minutes": 15,
    "sla_warning_pct": 70
  }'::jsonb;

ALTER TABLE accounts
  ADD COLUMN IF NOT EXISTS last_round_robin_agent_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;

COMMENT ON COLUMN accounts.routing_settings IS
  'Configuration for automatic lead round-robin distribution and inbox SLA timers.';
COMMENT ON COLUMN accounts.last_round_robin_agent_id IS
  'Tracks the last agent that was assigned a lead/conversation for fair cyclic distribution.';

-- 2. Extend conversations table
ALTER TABLE conversations
  ADD COLUMN IF NOT EXISTS waiting_since TIMESTAMPTZ;

ALTER TABLE conversations
  ADD COLUMN IF NOT EXISTS first_response_at TIMESTAMPTZ;

ALTER TABLE conversations
  ADD COLUMN IF NOT EXISTS first_response_time_seconds INTEGER;

ALTER TABLE conversations
  ADD COLUMN IF NOT EXISTS sla_status TEXT DEFAULT 'ok';

-- Drop existing check constraint if any before recreating
ALTER TABLE conversations
  DROP CONSTRAINT IF EXISTS conversations_sla_status_check;

ALTER TABLE conversations
  ADD CONSTRAINT conversations_sla_status_check
  CHECK (sla_status IN ('ok', 'warning', 'breached'));

CREATE INDEX IF NOT EXISTS idx_conversations_waiting_since
  ON conversations(account_id, waiting_since)
  WHERE waiting_since IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_conversations_sla_status
  ON conversations(account_id, sla_status);

COMMENT ON COLUMN conversations.waiting_since IS
  'Timestamp when the contact messaged and is awaiting an agent response.';
COMMENT ON COLUMN conversations.sla_status IS
  'Current SLA breach state: ok (within time), warning (approaching threshold), breached (exceeded SLA).';

-- 3. Extend deals table
ALTER TABLE deals
  ADD COLUMN IF NOT EXISTS assigned_agent_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_deals_assigned_agent
  ON deals(account_id, assigned_agent_id);

-- 4. Update bump_conversation_on_inbound RPC to start waiting_since
CREATE OR REPLACE FUNCTION public.bump_conversation_on_inbound(
  p_conversation_id UUID,
  p_last_message_text TEXT
)
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE conversations
  SET unread_count      = COALESCE(unread_count, 0) + 1,
      last_message_text = p_last_message_text,
      last_message_at   = NOW(),
      waiting_since     = COALESCE(waiting_since, NOW()),
      updated_at        = NOW()
  WHERE id = p_conversation_id;
$$;

REVOKE ALL ON FUNCTION public.bump_conversation_on_inbound(UUID, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.bump_conversation_on_inbound(UUID, TEXT) FROM anon;
REVOKE ALL ON FUNCTION public.bump_conversation_on_inbound(UUID, TEXT) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.bump_conversation_on_inbound(UUID, TEXT) TO service_role;

-- 5. Mark agent response RPC (stops waiting_since and computes response duration)
CREATE OR REPLACE FUNCTION public.record_conversation_agent_response(
  p_conversation_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_waiting_since TIMESTAMPTZ;
  v_first_response_at TIMESTAMPTZ;
  v_now TIMESTAMPTZ := NOW();
  v_response_seconds INTEGER;
BEGIN
  SELECT waiting_since, first_response_at
  INTO v_waiting_since, v_first_response_at
  FROM conversations
  WHERE id = p_conversation_id;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  IF v_first_response_at IS NULL AND v_waiting_since IS NOT NULL THEN
    v_response_seconds := EXTRACT(EPOCH FROM (v_now - v_waiting_since))::INTEGER;
    UPDATE conversations
    SET waiting_since = NULL,
        first_response_at = v_now,
        first_response_time_seconds = v_response_seconds,
        sla_status = 'ok',
        updated_at = v_now
    WHERE id = p_conversation_id;
  ELSE
    UPDATE conversations
    SET waiting_since = NULL,
        sla_status = 'ok',
        updated_at = v_now
    WHERE id = p_conversation_id;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.record_conversation_agent_response(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.record_conversation_agent_response(UUID) FROM anon;
GRANT EXECUTE ON FUNCTION public.record_conversation_agent_response(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_conversation_agent_response(UUID) TO service_role;
