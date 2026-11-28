-- Independent WooAPI catalog and entitlements. CRM plans are untouched.
CREATE TABLE IF NOT EXISTS public.whatsapp_api_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL, description TEXT, price_cents INTEGER NOT NULL DEFAULT 0 CHECK (price_cents >= 0),
  currency TEXT NOT NULL DEFAULT 'BRL', interval TEXT NOT NULL DEFAULT 'month' CHECK (interval IN ('month', 'year')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.whatsapp_api_plan_limits (
  plan_id UUID PRIMARY KEY REFERENCES public.whatsapp_api_plans(id) ON DELETE CASCADE,
  max_messages_monthly INTEGER NOT NULL CHECK (max_messages_monthly >= 0), max_channels INTEGER NOT NULL CHECK (max_channels >= 0),
  max_requests_per_minute INTEGER NOT NULL CHECK (max_requests_per_minute >= 0), max_webhooks INTEGER NOT NULL CHECK (max_webhooks >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.whatsapp_api_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), account_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  plan_id UUID NOT NULL REFERENCES public.whatsapp_api_plans(id), status TEXT NOT NULL DEFAULT 'trial'
    CHECK (status IN ('active', 'trial', 'past_due', 'suspended', 'canceled')),
  current_period_start TIMESTAMPTZ NOT NULL DEFAULT now(), current_period_end TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '14 days'),
  cancel_at_period_end BOOLEAN NOT NULL DEFAULT FALSE, provider TEXT, provider_subscription_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT whatsapp_api_subscriptions_account_key UNIQUE (account_id)
);
CREATE TABLE IF NOT EXISTS public.whatsapp_api_usage_counters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), account_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  metric TEXT NOT NULL CHECK (metric IN ('messages', 'requests')), period_key TEXT NOT NULL, count BIGINT NOT NULL DEFAULT 0 CHECK (count >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(), CONSTRAINT whatsapp_api_usage_key UNIQUE (account_id, metric, period_key)
);
CREATE INDEX IF NOT EXISTS whatsapp_api_subscriptions_account_idx ON public.whatsapp_api_subscriptions(account_id);
CREATE INDEX IF NOT EXISTS whatsapp_api_usage_account_idx ON public.whatsapp_api_usage_counters(account_id);
ALTER TABLE public.whatsapp_api_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_api_plan_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_api_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_api_usage_counters ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS whatsapp_api_plans_public_read ON public.whatsapp_api_plans;
CREATE POLICY whatsapp_api_plans_public_read ON public.whatsapp_api_plans FOR SELECT USING (is_active = TRUE);
DROP POLICY IF EXISTS whatsapp_api_plan_limits_public_read ON public.whatsapp_api_plan_limits;
CREATE POLICY whatsapp_api_plan_limits_public_read ON public.whatsapp_api_plan_limits FOR SELECT USING (TRUE);
DROP POLICY IF EXISTS whatsapp_api_subscriptions_account_read ON public.whatsapp_api_subscriptions;
CREATE POLICY whatsapp_api_subscriptions_account_read ON public.whatsapp_api_subscriptions FOR SELECT USING (is_account_member(account_id) OR is_platform_member('support'));
DROP POLICY IF EXISTS whatsapp_api_usage_account_read ON public.whatsapp_api_usage_counters;
CREATE POLICY whatsapp_api_usage_account_read ON public.whatsapp_api_usage_counters FOR SELECT USING (is_account_member(account_id) OR is_platform_member('support'));
INSERT INTO public.whatsapp_api_plans (code, name, description, price_cents) VALUES
  ('api_start', 'Minha API Start', 'API WhatsApp para integrações iniciais.', 9900),
  ('api_pro', 'Minha API Pro', 'Mais mensagens, números e webhooks.', 19900),
  ('api_business', 'Minha API Business', 'Maior volume para operações profissionais.', 39900)
ON CONFLICT (code) DO NOTHING;
INSERT INTO public.whatsapp_api_plan_limits (plan_id, max_messages_monthly, max_channels, max_requests_per_minute, max_webhooks)
SELECT id, 1000, 1, 60, 2 FROM public.whatsapp_api_plans WHERE code = 'api_start' ON CONFLICT (plan_id) DO NOTHING;
INSERT INTO public.whatsapp_api_plan_limits (plan_id, max_messages_monthly, max_channels, max_requests_per_minute, max_webhooks)
SELECT id, 10000, 3, 120, 10 FROM public.whatsapp_api_plans WHERE code = 'api_pro' ON CONFLICT (plan_id) DO NOTHING;
INSERT INTO public.whatsapp_api_plan_limits (plan_id, max_messages_monthly, max_channels, max_requests_per_minute, max_webhooks)
SELECT id, 50000, 10, 300, 50 FROM public.whatsapp_api_plans WHERE code = 'api_business' ON CONFLICT (plan_id) DO NOTHING;
COMMENT ON TABLE public.whatsapp_api_plans IS 'Independent WooAPI catalog; never mix with CRM plans.';
