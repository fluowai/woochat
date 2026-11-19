-- ============================================================
-- 083_freellm_integration.sql — FreeLLM (Wootech) integration & platform credits
-- ============================================================

-- 1. Allow 'freellm' provider in ai_configs and add platform credits support
ALTER TABLE ai_configs
  DROP CONSTRAINT IF EXISTS ai_configs_provider_check;

ALTER TABLE ai_configs
  ADD CONSTRAINT ai_configs_provider_check
  CHECK (provider IN ('openai', 'anthropic', 'openai_compatible', 'freellm'));

ALTER TABLE ai_configs
  ADD COLUMN IF NOT EXISTS use_platform_credits BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS freellm_endpoint_type TEXT NOT NULL DEFAULT 'chat_completions';

ALTER TABLE ai_configs
  DROP CONSTRAINT IF EXISTS ai_configs_freellm_endpoint_type_check;

ALTER TABLE ai_configs
  ADD CONSTRAINT ai_configs_freellm_endpoint_type_check
  CHECK (freellm_endpoint_type IN ('chat_completions', 'responses', 'messages'));

-- Make api_key nullable when use_platform_credits is TRUE
ALTER TABLE ai_configs ALTER COLUMN api_key DROP NOT NULL;

-- 2. Allow 'freellm' provider in ai_usage_log
ALTER TABLE ai_usage_log
  DROP CONSTRAINT IF EXISTS ai_usage_log_provider_check;

ALTER TABLE ai_usage_log
  ADD CONSTRAINT ai_usage_log_provider_check
  CHECK (provider IN ('openai', 'anthropic', 'openai_compatible', 'freellm'));

-- 3. FreeLLM Account Credits (released by Mega Admin for Account X to use in their agents)
CREATE TABLE IF NOT EXISTS public.freellm_account_credits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  allocated_tokens BIGINT NOT NULL DEFAULT 1000000, -- default 1M tokens
  used_tokens BIGINT NOT NULL DEFAULT 0,
  allow_agents BOOLEAN NOT NULL DEFAULT TRUE,
  granted_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT freellm_account_credits_account_id_key UNIQUE (account_id)
);

CREATE INDEX IF NOT EXISTS idx_freellm_account_credits_account ON public.freellm_account_credits(account_id);

ALTER TABLE public.freellm_account_credits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS freellm_credits_select ON public.freellm_account_credits;
CREATE POLICY freellm_credits_select ON public.freellm_account_credits
  FOR SELECT USING (is_account_member(account_id) OR is_platform_member('support'));

DROP POLICY IF EXISTS freellm_credits_admin ON public.freellm_account_credits;
CREATE POLICY freellm_credits_admin ON public.freellm_account_credits
  FOR ALL USING (is_platform_member('mega_admin'));

-- 4. Platform FreeLLM Master Configuration (managed globally by Mega Admin)
CREATE TABLE IF NOT EXISTS public.platform_freellm_config (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  base_url TEXT NOT NULL DEFAULT 'https://free.wootech.com.br/v1',
  api_key_encrypted TEXT,
  default_model TEXT NOT NULL DEFAULT 'auto',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.platform_freellm_config ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS platform_freellm_select ON public.platform_freellm_config;
CREATE POLICY platform_freellm_select ON public.platform_freellm_config
  FOR SELECT USING (is_platform_member('support'));

DROP POLICY IF EXISTS platform_freellm_admin ON public.platform_freellm_config;
CREATE POLICY platform_freellm_admin ON public.platform_freellm_config
  FOR ALL USING (is_platform_member('mega_admin'));

-- Seed default platform FreeLLM configuration row if none exists
INSERT INTO public.platform_freellm_config (base_url, default_model, is_active)
SELECT 'https://free.wootech.com.br/v1', 'auto', TRUE
WHERE NOT EXISTS (SELECT 1 FROM public.platform_freellm_config);
