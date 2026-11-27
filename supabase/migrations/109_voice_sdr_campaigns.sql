-- Voice SDR campaigns: additive, idempotent, tenant-scoped.

CREATE TABLE IF NOT EXISTS public.voice_provider_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('twilio','zenvia','nvoip','vonage','plivo','custom')),
  display_name text NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','disabled','error')),
  credentials_encrypted text,
  default_from_number text,
  webhook_secret_encrypted text,
  configuration jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_tested_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_voice_provider_accounts_account ON public.voice_provider_accounts(account_id, status);

CREATE TABLE IF NOT EXISTS public.voice_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','validating','ready','running','paused','completed','failed','cancelled')),
  provider_account_id uuid REFERENCES public.voice_provider_accounts(id) ON DELETE SET NULL,
  agent_id uuid REFERENCES public.ai_agent_presets(id) ON DELETE SET NULL,
  from_number text,
  campaign_type text NOT NULL DEFAULT 'sdr' CHECK (campaign_type IN ('sdr','survey','confirmation','reactivation','notification')),
  dial_mode text NOT NULL DEFAULT 'progressive' CHECK (dial_mode IN ('progressive','predictive','preview')),
  concurrency_limit integer NOT NULL DEFAULT 1 CHECK (concurrency_limit BETWEEN 1 AND 100),
  daily_call_limit integer NOT NULL DEFAULT 100 CHECK (daily_call_limit BETWEEN 1 AND 100000),
  max_attempts integer NOT NULL DEFAULT 3 CHECK (max_attempts BETWEEN 1 AND 20),
  retry_policy jsonb NOT NULL DEFAULT '{"no_answer_hours":4,"busy_hours":2,"failed_hours":24}'::jsonb,
  business_hours jsonb NOT NULL DEFAULT '{"timezone":"America/Sao_Paulo","days":[1,2,3,4,5],"start":"08:00","end":"18:00"}'::jsonb,
  recording_policy text NOT NULL DEFAULT 'consent' CHECK (recording_policy IN ('always','consent','never')),
  consent_policy text NOT NULL DEFAULT 'required' CHECK (consent_policy IN ('required','legitimate_interest','manual_review')),
  agent_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  script_version integer NOT NULL DEFAULT 1,
  created_by uuid,
  started_at timestamptz,
  paused_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_voice_campaigns_account ON public.voice_campaigns(account_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS public.voice_campaign_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  campaign_id uuid NOT NULL REFERENCES public.voice_campaigns(id) ON DELETE CASCADE,
  contact_id uuid REFERENCES public.contacts(id) ON DELETE SET NULL,
  lead_id uuid REFERENCES public.prospecting_leads(id) ON DELETE SET NULL,
  external_id text,
  name_snapshot text,
  phone_original text NOT NULL,
  phone_e164 text,
  phone_type text CHECK (phone_type IS NULL OR phone_type IN ('mobile','fixed','unknown')),
  validation_status text NOT NULL DEFAULT 'pending' CHECK (validation_status IN ('pending','valid','invalid','duplicate','blocked','no_consent','already_contacted','ready')),
  consent_status text NOT NULL DEFAULT 'unknown' CHECK (consent_status IN ('unknown','granted','denied','not_required','manual_review')),
  do_not_call boolean NOT NULL DEFAULT false,
  priority integer NOT NULL DEFAULT 0,
  attempt_count integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz,
  last_attempt_at timestamptz,
  final_outcome text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_voice_campaign_contacts_queue ON public.voice_campaign_contacts(campaign_id, validation_status, next_attempt_at, priority DESC);
CREATE INDEX IF NOT EXISTS idx_voice_campaign_contacts_phone ON public.voice_campaign_contacts(account_id, phone_e164);

CREATE TABLE IF NOT EXISTS public.voice_calls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  campaign_id uuid REFERENCES public.voice_campaigns(id) ON DELETE SET NULL,
  campaign_contact_id uuid REFERENCES public.voice_campaign_contacts(id) ON DELETE SET NULL,
  provider text NOT NULL,
  provider_call_id text,
  direction text NOT NULL DEFAULT 'outbound' CHECK (direction IN ('inbound','outbound')),
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','reserved','dialing','ringing','answered','screening','ai_conversation','transferred','completed','no_answer','busy','voicemail','failed','cancelled')),
  from_number text,
  to_number text,
  started_at timestamptz,
  answered_at timestamptz,
  ended_at timestamptz,
  duration_seconds integer,
  hangup_cause text,
  recording_url text,
  recording_storage_path text,
  cost_estimate numeric(12,6),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_voice_calls_provider_event ON public.voice_calls(provider, provider_call_id) WHERE provider_call_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_voice_calls_account ON public.voice_calls(account_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.voice_call_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  voice_call_id uuid REFERENCES public.voice_calls(id) ON DELETE CASCADE,
  provider text NOT NULL,
  provider_event_id text,
  event_type text NOT NULL,
  event_at timestamptz NOT NULL DEFAULT now(),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  signature_valid boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_voice_call_events_provider_event ON public.voice_call_events(provider, provider_event_id) WHERE provider_event_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.voice_do_not_call (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  phone_e164 text NOT NULL,
  reason text,
  source text NOT NULL DEFAULT 'manual',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(account_id, phone_e164)
);

CREATE TABLE IF NOT EXISTS public.voice_transcripts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  voice_call_id uuid NOT NULL REFERENCES public.voice_calls(id) ON DELETE CASCADE,
  language text NOT NULL DEFAULT 'pt-BR',
  transcript text,
  segments jsonb NOT NULL DEFAULT '[]'::jsonb,
  summary text,
  sentiment text,
  intent text,
  confidence numeric(5,4),
  ai_model text,
  prompt_version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.voice_provider_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.voice_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.voice_campaign_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.voice_calls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.voice_call_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.voice_do_not_call ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.voice_transcripts ENABLE ROW LEVEL SECURITY;

DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['voice_provider_accounts','voice_campaigns','voice_campaign_contacts','voice_calls','voice_call_events','voice_do_not_call','voice_transcripts'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I_select ON public.%I', t, t);
    EXECUTE format('CREATE POLICY %I_select ON public.%I FOR SELECT USING (is_account_member(account_id) OR (SELECT is_platform_member(''mega_admin'')))', t, t);
    EXECUTE format('DROP POLICY IF EXISTS %I_write ON public.%I', t, t);
    EXECUTE format('CREATE POLICY %I_write ON public.%I FOR ALL USING (is_account_member(account_id, ''agent'') OR (SELECT is_platform_member(''mega_admin''))) WITH CHECK (is_account_member(account_id, ''agent'') OR (SELECT is_platform_member(''mega_admin'')))', t, t);
  END LOOP;
END $$;
