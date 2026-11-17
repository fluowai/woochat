-- ============================================================
-- 080_waha_multi_instance_production.sql
--
-- 1. Link conversations to their originating/assigned WhatsApp
--    channel (`whatsapp_channels.id`) so multi-instance accounts
--    (multiple named WAHA sessions) route outbound replies through
--    the exact instance that owns the conversation.
-- 2. Mark legacy non-Meta rows (e.g. phone_number_id starting with '+'
--    or access_token from legacy wa-akg) as disconnected so they do
--    not shadow active WAHA instances during outbound routing.
-- ============================================================

ALTER TABLE public.conversations
  ADD COLUMN IF NOT EXISTS channel_id UUID REFERENCES public.whatsapp_channels(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_conversations_channel_id
  ON public.conversations(account_id, channel_id)
  WHERE channel_id IS NOT NULL;

UPDATE public.whatsapp_config
SET status = 'disconnected',
    updated_at = NOW()
WHERE provider = 'meta'
  AND status = 'connected'
  AND (
    phone_number_id LIKE '+%'
    OR access_token LIKE 'wa-akg-%'
  );

UPDATE public.whatsapp_channels
SET connection_state = 'disconnected',
    updated_at = NOW()
WHERE provider = 'meta'
  AND connection_state = 'connected'
  AND (
    phone_number_id LIKE '+%'
    OR access_token IS NULL
    OR access_token LIKE 'wa-akg-%'
  );
