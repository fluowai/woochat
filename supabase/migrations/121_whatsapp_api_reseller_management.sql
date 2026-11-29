-- API-only reseller configuration. CRM reseller settings remain unchanged.
CREATE TABLE IF NOT EXISTS public.whatsapp_api_reseller_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reseller_id UUID NOT NULL UNIQUE REFERENCES public.resellers(id) ON DELETE CASCADE,
  default_plan_id UUID REFERENCES public.whatsapp_api_plans(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  margin_percent NUMERIC(5,2) NOT NULL DEFAULT 20 CHECK (margin_percent >= 0 AND margin_percent <= 100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS whatsapp_api_reseller_settings_plan_idx
  ON public.whatsapp_api_reseller_settings(default_plan_id);

ALTER TABLE public.whatsapp_api_reseller_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS whatsapp_api_reseller_settings_platform ON public.whatsapp_api_reseller_settings;
CREATE POLICY whatsapp_api_reseller_settings_platform ON public.whatsapp_api_reseller_settings
  FOR ALL USING (is_platform_member('support'))
  WITH CHECK (is_platform_member('mega_admin'));
