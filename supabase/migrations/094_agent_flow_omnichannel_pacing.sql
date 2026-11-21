-- ============================================================
-- 094_agent_flow_omnichannel_pacing.sql
--
-- Woodesk / WooChat — Extensões para Agentes Autônomos, Vínculo de Fluxos,
-- Múltiplas Instâncias em Lista, Suporte Omnichannel e Humanização (Typing Presence).
--
-- Idempotente, não-destrutiva e retrocompatível.
-- ============================================================

-- 1. Colunas em ai_agent_presets para vinculação de fluxo, canais e humanização
ALTER TABLE public.ai_agent_presets
  ADD COLUMN IF NOT EXISTS flow_id UUID REFERENCES public.flows(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS whatsapp_channel_ids UUID[] NOT NULL DEFAULT '{}'::uuid[],
  ADD COLUMN IF NOT EXISTS supported_channels TEXT[] NOT NULL DEFAULT ARRAY['whatsapp']::text[],
  ADD COLUMN IF NOT EXISTS human_delay_enabled BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS typing_speed_wpm INTEGER NOT NULL DEFAULT 45,
  ADD COLUMN IF NOT EXISTS autonomous_actions JSONB NOT NULL DEFAULT '{"update_contact": true, "move_deal": true, "schedule_meeting": true}'::jsonb;

-- 2. Coluna em conversations para rastrear o tipo de canal (WhatsApp, Webchat, Instagram, etc)
ALTER TABLE public.conversations
  ADD COLUMN IF NOT EXISTS channel_type TEXT NOT NULL DEFAULT 'whatsapp';

-- 3. Índices de performance
CREATE INDEX IF NOT EXISTS idx_ai_agent_presets_flow
  ON public.ai_agent_presets(account_id, flow_id);

CREATE INDEX IF NOT EXISTS idx_ai_agent_presets_channel_ids
  ON public.ai_agent_presets USING GIN (whatsapp_channel_ids);

CREATE INDEX IF NOT EXISTS idx_ai_agent_presets_supported_channels
  ON public.ai_agent_presets USING GIN (supported_channels);

CREATE INDEX IF NOT EXISTS idx_conversations_channel_type
  ON public.conversations(account_id, channel_type);

-- 4. Backfill retrocompatível: popula whatsapp_channel_ids a partir do canal único legado
UPDATE public.ai_agent_presets
SET whatsapp_channel_ids = ARRAY[whatsapp_channel_id]
WHERE whatsapp_channel_id IS NOT NULL
  AND (whatsapp_channel_ids IS NULL OR array_length(whatsapp_channel_ids, 1) IS NULL);
