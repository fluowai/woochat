-- WooChat Voicebox configuration and per-agent voice policy.
-- Additive and idempotent: existing agents remain text-only.

CREATE TABLE IF NOT EXISTS public.voicebox_configs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL UNIQUE REFERENCES public.accounts(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT false,
  default_voice_id text NOT NULL DEFAULT 'woochat-consultant-pt',
  language text NOT NULL DEFAULT 'pt-BR',
  default_speed numeric(3,2) NOT NULL DEFAULT 1.0 CHECK (default_speed > 0 AND default_speed <= 2),
  fallback_to_text boolean NOT NULL DEFAULT true,
  max_chars integer NOT NULL DEFAULT 1200 CHECK (max_chars BETWEEN 100 AND 5000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.ai_agent_presets
  ADD COLUMN IF NOT EXISTS voice_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS voice_profile_id text,
  ADD COLUMN IF NOT EXISTS voice_reply_mode text NOT NULL DEFAULT 'text'
    CHECK (voice_reply_mode IN ('text', 'voice', 'text_and_voice')),
  ADD COLUMN IF NOT EXISTS voice_speed numeric(3,2) CHECK (voice_speed IS NULL OR (voice_speed > 0 AND voice_speed <= 2));

ALTER TABLE public.voicebox_configs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS voicebox_configs_select ON public.voicebox_configs;
CREATE POLICY voicebox_configs_select ON public.voicebox_configs FOR SELECT
  USING (is_account_member(account_id) OR (SELECT is_platform_member('mega_admin')));
DROP POLICY IF EXISTS voicebox_configs_write ON public.voicebox_configs;
CREATE POLICY voicebox_configs_write ON public.voicebox_configs FOR ALL
  USING (is_account_member(account_id, 'admin') OR (SELECT is_platform_member('mega_admin')))
  WITH CHECK (is_account_member(account_id, 'admin') OR (SELECT is_platform_member('mega_admin')));

DROP TRIGGER IF EXISTS set_voicebox_configs_updated_at ON public.voicebox_configs;
CREATE TRIGGER set_voicebox_configs_updated_at BEFORE UPDATE ON public.voicebox_configs
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
