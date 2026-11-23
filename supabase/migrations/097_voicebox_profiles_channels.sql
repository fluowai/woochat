-- Voicebox profiles, consent and channel policy. Additive and idempotent.
CREATE TABLE IF NOT EXISTS public.voicebox_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  name text NOT NULL,
  provider_profile_id text,
  source_path text,
  consent_confirmed boolean NOT NULL DEFAULT false,
  consent_actor uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  consent_at timestamptz,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','ready','failed','revoked')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_voicebox_profiles_account ON public.voicebox_profiles(account_id);
ALTER TABLE public.voicebox_profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS voicebox_profiles_select ON public.voicebox_profiles;
CREATE POLICY voicebox_profiles_select ON public.voicebox_profiles FOR SELECT USING (is_account_member(account_id));
DROP POLICY IF EXISTS voicebox_profiles_write ON public.voicebox_profiles;
CREATE POLICY voicebox_profiles_write ON public.voicebox_profiles FOR ALL USING (is_account_member(account_id,'admin')) WITH CHECK (is_account_member(account_id,'admin'));

CREATE TABLE IF NOT EXISTS public.voicebox_channel_bindings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  channel_id uuid NOT NULL REFERENCES public.whatsapp_channels(id) ON DELETE CASCADE,
  profile_id uuid REFERENCES public.voicebox_profiles(id) ON DELETE SET NULL,
  enabled boolean NOT NULL DEFAULT true,
  reply_mode text NOT NULL DEFAULT 'voice' CHECK (reply_mode IN ('text','voice','text_and_voice')),
  UNIQUE(account_id, channel_id)
);
ALTER TABLE public.voicebox_channel_bindings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS voicebox_channel_bindings_select ON public.voicebox_channel_bindings;
CREATE POLICY voicebox_channel_bindings_select ON public.voicebox_channel_bindings FOR SELECT USING (is_account_member(account_id));
DROP POLICY IF EXISTS voicebox_channel_bindings_write ON public.voicebox_channel_bindings;
CREATE POLICY voicebox_channel_bindings_write ON public.voicebox_channel_bindings FOR ALL USING (is_account_member(account_id,'admin')) WITH CHECK (is_account_member(account_id,'admin'));

DROP TRIGGER IF EXISTS set_voicebox_profiles_updated_at ON public.voicebox_profiles;
CREATE TRIGGER set_voicebox_profiles_updated_at BEFORE UPDATE ON public.voicebox_profiles FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
