-- ============================================================
-- 060_wootech_roles_and_resellers.sql
-- Wootech CRM Enterprise Multi-tenant, White Label & Telephony Foundation
-- Idempotent migration supporting:
--   - 5 roles (Mega Admin, Reseller Admin, Company Admin, Supervisor, Agent)
--   - Resellers (White Label entities, custom domains, branding)
--   - Extended Accounts with reseller linkage and quotas
--   - Departments & Queues
--   - Telephony & Call Sessions
--   - Dialer Campaigns & Leads
--   - Multi-model AI Agents & Tooling
--   - Audit Events
-- ============================================================

-- 1. Extend account_role_enum safely
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'account_role_enum') THEN
    CREATE TYPE account_role_enum AS ENUM (
      'mega_admin',
      'reseller_admin',
      'company_admin',
      'owner',
      'admin',
      'supervisor',
      'agent',
      'viewer'
    );
  ELSE
    ALTER TYPE account_role_enum ADD VALUE IF NOT EXISTS 'mega_admin';
    ALTER TYPE account_role_enum ADD VALUE IF NOT EXISTS 'reseller_admin';
    ALTER TYPE account_role_enum ADD VALUE IF NOT EXISTS 'company_admin';
    ALTER TYPE account_role_enum ADD VALUE IF NOT EXISTS 'supervisor';
  END IF;
END $$;

-- 2. RESELLERS (White Label Partners)
CREATE TABLE IF NOT EXISTS resellers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  domain TEXT UNIQUE,
  logo_url TEXT,
  favicon_url TEXT,
  primary_color TEXT DEFAULT '#1748C8',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'trial')),
  max_companies INT NOT NULL DEFAULT 50,
  max_agents INT NOT NULL DEFAULT 250,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_resellers_slug ON resellers(slug);
CREATE INDEX IF NOT EXISTS idx_resellers_domain ON resellers(domain);

ALTER TABLE resellers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Mega admins can manage all resellers" ON resellers;
CREATE POLICY "Mega admins can manage all resellers" ON resellers
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.user_id = auth.uid()
        AND profiles.account_role = 'mega_admin'
    )
  );

DROP POLICY IF EXISTS "Reseller admins can view own reseller" ON resellers;
CREATE POLICY "Reseller admins can view own reseller" ON resellers
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM accounts
      JOIN profiles ON profiles.account_id = accounts.id
      WHERE profiles.user_id = auth.uid()
        AND accounts.reseller_id = resellers.id
        AND profiles.account_role IN ('reseller_admin', 'mega_admin')
    )
  );

-- 3. Extend ACCOUNTS with reseller_id, quotas, and status
ALTER TABLE accounts
  ADD COLUMN IF NOT EXISTS reseller_id UUID REFERENCES resellers(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS account_type TEXT NOT NULL DEFAULT 'company' CHECK (account_type IN ('saas_master', 'reseller', 'company')),
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'grace_period')),
  ADD COLUMN IF NOT EXISTS plan_id TEXT NOT NULL DEFAULT 'pro',
  ADD COLUMN IF NOT EXISTS max_agents INT NOT NULL DEFAULT 10,
  ADD COLUMN IF NOT EXISTS max_channels INT NOT NULL DEFAULT 2,
  ADD COLUMN IF NOT EXISTS monthly_ai_token_budget BIGINT NOT NULL DEFAULT 500000,
  ADD COLUMN IF NOT EXISTS monthly_voice_minutes_budget INT NOT NULL DEFAULT 300;

CREATE INDEX IF NOT EXISTS idx_accounts_reseller_id ON accounts(reseller_id);

-- 4. DEPARTMENTS & QUEUES (AD-08 / SU-02)
CREATE TABLE IF NOT EXISTS departments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  routing_strategy TEXT NOT NULL DEFAULT 'round_robin' CHECK (routing_strategy IN ('round_robin', 'least_active', 'manual', 'broadcast')),
  sla_minutes INT NOT NULL DEFAULT 15,
  business_hours JSONB DEFAULT '{"mon_fri": {"start": "08:00", "end": "18:00"}, "sat": {"start": "08:00", "end": "12:00"}}'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_departments_account_id ON departments(account_id);
ALTER TABLE departments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Members can view departments" ON departments;
CREATE POLICY "Members can view departments" ON departments
  FOR SELECT USING (is_account_member(account_id, 'viewer'));

DROP POLICY IF EXISTS "Admins can manage departments" ON departments;
CREATE POLICY "Admins can manage departments" ON departments
  FOR ALL USING (is_account_member(account_id, 'admin'));

-- 5. DEPARTMENT MEMBERS
CREATE TABLE IF NOT EXISTS department_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  department_id UUID NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  is_active BOOLEAN NOT NULL DEFAULT true,
  priority INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(department_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_dept_members_dept ON department_members(department_id);
CREATE INDEX IF NOT EXISTS idx_dept_members_user ON department_members(user_id);
ALTER TABLE department_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Members can view department members" ON department_members;
CREATE POLICY "Members can view department members" ON department_members
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM departments
      WHERE departments.id = department_members.department_id
        AND is_account_member(departments.account_id, 'viewer')
    )
  );

DROP POLICY IF EXISTS "Admins can manage department members" ON department_members;
CREATE POLICY "Admins can manage department members" ON department_members
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM departments
      WHERE departments.id = department_members.department_id
        AND is_account_member(departments.account_id, 'admin')
    )
  );

-- 6. TELEPHONY EXTENSIONS & RAMAIS (AD-04)
CREATE TABLE IF NOT EXISTS telephony_extensions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  extension_number TEXT NOT NULL,
  sip_username TEXT NOT NULL,
  sip_password TEXT,
  sip_domain TEXT NOT NULL DEFAULT 'sip.wootech.com.br',
  caller_id TEXT,
  webrtc_enabled BOOLEAN NOT NULL DEFAULT true,
  status TEXT NOT NULL DEFAULT 'offline' CHECK (status IN ('offline', 'available', 'busy', 'paused')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(account_id, extension_number)
);

CREATE INDEX IF NOT EXISTS idx_extensions_account_id ON telephony_extensions(account_id);
ALTER TABLE telephony_extensions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Members can view extensions" ON telephony_extensions;
CREATE POLICY "Members can view extensions" ON telephony_extensions
  FOR SELECT USING (is_account_member(account_id, 'agent'));

DROP POLICY IF EXISTS "Admins can manage extensions" ON telephony_extensions;
CREATE POLICY "Admins can manage extensions" ON telephony_extensions
  FOR ALL USING (is_account_member(account_id, 'admin'));

-- 7. CALL SESSIONS (SU-04 / AT-03)
CREATE TABLE IF NOT EXISTS call_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  contact_id UUID REFERENCES contacts(id) ON DELETE SET NULL,
  department_id UUID REFERENCES departments(id) ON DELETE SET NULL,
  caller_number TEXT NOT NULL,
  callee_number TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('inbound', 'outbound')),
  provider TEXT NOT NULL DEFAULT 'sip' CHECK (provider IN ('sip', 'wacalls', 'meta')),
  status TEXT NOT NULL DEFAULT 'initiated' CHECK (status IN ('initiated', 'ringing', 'answered', 'held', 'transferring', 'ended', 'failed', 'busy', 'no_answer')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  answered_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ,
  duration_seconds INT NOT NULL DEFAULT 0,
  recording_url TEXT,
  transcription TEXT,
  outcome TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_call_sessions_account_id ON call_sessions(account_id);
CREATE INDEX IF NOT EXISTS idx_call_sessions_contact_id ON call_sessions(contact_id);
CREATE INDEX IF NOT EXISTS idx_call_sessions_user_id ON call_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_call_sessions_started_at ON call_sessions(started_at DESC);
ALTER TABLE call_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Agents can view and insert calls" ON call_sessions;
CREATE POLICY "Agents can view and insert calls" ON call_sessions
  FOR SELECT USING (is_account_member(account_id, 'agent'));

DROP POLICY IF EXISTS "Agents can update calls" ON call_sessions;
CREATE POLICY "Agents can update calls" ON call_sessions
  FOR ALL USING (is_account_member(account_id, 'agent'));

-- 8. DIALER CAMPAIGNS & LEADS (AD-05 / SU-06 / AT-06)
CREATE TABLE IF NOT EXISTS dialer_campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  department_id UUID REFERENCES departments(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'running', 'paused', 'completed', 'canceled')),
  dialer_mode TEXT NOT NULL DEFAULT 'progressive' CHECK (dialer_mode IN ('manual', 'click_to_call', 'progressive')),
  script_content TEXT,
  max_attempts INT NOT NULL DEFAULT 3,
  retry_interval_minutes INT NOT NULL DEFAULT 60,
  total_leads INT NOT NULL DEFAULT 0,
  completed_leads INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dialer_campaigns_account ON dialer_campaigns(account_id);
ALTER TABLE dialer_campaigns ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Members can view dialer campaigns" ON dialer_campaigns;
CREATE POLICY "Members can view dialer campaigns" ON dialer_campaigns
  FOR SELECT USING (is_account_member(account_id, 'agent'));

DROP POLICY IF EXISTS "Supervisors and admins can manage dialer campaigns" ON dialer_campaigns;
CREATE POLICY "Supervisors and admins can manage dialer campaigns" ON dialer_campaigns
  FOR ALL USING (is_account_member(account_id, 'admin'));

CREATE TABLE IF NOT EXISTS dialer_leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id UUID NOT NULL REFERENCES dialer_campaigns(id) ON DELETE CASCADE,
  contact_id UUID REFERENCES contacts(id) ON DELETE SET NULL,
  phone TEXT NOT NULL,
  name TEXT,
  custom_data JSONB DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'calling', 'completed', 'busy', 'no_answer', 'opt_out', 'failed')),
  attempts_count INT NOT NULL DEFAULT 0,
  assigned_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  last_call_at TIMESTAMPTZ,
  next_attempt_at TIMESTAMPTZ,
  result_outcome TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dialer_leads_campaign ON dialer_leads(campaign_id);
CREATE INDEX IF NOT EXISTS idx_dialer_leads_status ON dialer_leads(status);
ALTER TABLE dialer_leads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Agents can view and update leads" ON dialer_leads;
CREATE POLICY "Agents can view and update leads" ON dialer_leads
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM dialer_campaigns
      WHERE dialer_campaigns.id = dialer_leads.campaign_id
        AND is_account_member(dialer_campaigns.account_id, 'agent')
    )
  );

-- 9. AUDIT EVENTS (MA-10 / LGPD)
CREATE TABLE IF NOT EXISTS audit_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID REFERENCES accounts(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  payload JSONB DEFAULT '{}'::jsonb,
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_events_account ON audit_events(account_id);
CREATE INDEX IF NOT EXISTS idx_audit_events_created ON audit_events(created_at DESC);
ALTER TABLE audit_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can view audit events" ON audit_events;
CREATE POLICY "Admins can view audit events" ON audit_events
  FOR SELECT USING (is_account_member(account_id, 'admin'));

DROP POLICY IF EXISTS "System can insert audit events" ON audit_events;
CREATE POLICY "System can insert audit events" ON audit_events
  FOR INSERT WITH CHECK (true);
