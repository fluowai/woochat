-- ============================================================
-- 089_agent_instance_binding.sql
--
-- Woodesk / WooChat — Vinculação de Agentes de IA a Instâncias do WhatsApp
-- Permite associar agentes a instâncias específicas (whatsapp_channels)
-- ou deixá-los globais (todas as instâncias), com ativação individual.
--
-- Idempotente, não-destrutiva e compatível com RLS.
-- ============================================================

-- 1. Colunas em ai_agent_presets
ALTER TABLE public.ai_agent_presets
  ADD COLUMN IF NOT EXISTS whatsapp_channel_id UUID REFERENCES public.whatsapp_channels(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

-- 2. Coluna em whatsapp_channels para consulta direta do agente da instância
ALTER TABLE public.whatsapp_channels
  ADD COLUMN IF NOT EXISTS ai_agent_id UUID REFERENCES public.ai_agent_presets(id) ON DELETE SET NULL;

-- 3. Índices para performance em consultas de mensagens inbound
CREATE INDEX IF NOT EXISTS idx_ai_agent_presets_channel
  ON public.ai_agent_presets(account_id, whatsapp_channel_id);

CREATE INDEX IF NOT EXISTS idx_whatsapp_channels_agent
  ON public.whatsapp_channels(account_id, ai_agent_id);
