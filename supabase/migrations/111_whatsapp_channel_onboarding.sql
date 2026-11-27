-- Onboarding operacional por instância WhatsApp.
-- Uma instância conectada só fica pronta para atendimento quando possui
-- pelo menos um responsável humano para receber as conversas.

ALTER TABLE public.whatsapp_channels
  ADD COLUMN IF NOT EXISTS human_fallback_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS business_hours_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS business_hours JSONB NOT NULL DEFAULT '{"timezone":"America/Sao_Paulo","days":[1,2,3,4,5],"start":"08:00","end":"18:00"}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_whatsapp_channels_human_fallback
  ON public.whatsapp_channels(account_id, human_fallback_user_id);
