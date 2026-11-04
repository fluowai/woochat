-- ============================================================
-- 048_woodesk_saas_platform
--
-- Woodesk Comercial — Stage 3: SaaS multi-tenancy & platform foundation:
--   * platform_members   — Mega Admins (platform operators at Wootech)
--   * plans              — Product subscription tiers
--   * plan_limits        — Resource caps per tier
--   * subscriptions      — Tenant plan assignments and lifecycle
--   * usage_counters     — Metered consumption (tokens, contacts, etc.)
--   * audit_log          — Administrative audit trail
--
-- ADDITIVE and IDEMPOTENT. Follows 017 and 047 conventions.
-- ============================================================

-- ============================================================
-- 1. Helper: check platform membership
-- ============================================================
CREATE TABLE IF NOT EXISTS platform_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'mega_admin' CHECK (role IN ('mega_admin', 'support')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT platform_members_user_id_key UNIQUE (user_id)
);

CREATE OR REPLACE FUNCTION is_platform_member(required_role TEXT DEFAULT 'support')
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM platform_members
    WHERE user_id = auth.uid()
      AND (
        required_role = 'support'
        OR (required_role = 'mega_admin' AND role = 'mega_admin')
      )
  );
$$;

ALTER TABLE platform_members ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS platform_members_select ON platform_members;
DROP POLICY IF EXISTS platform_members_all ON platform_members;
CREATE POLICY platform_members_select ON platform_members
  FOR SELECT USING (is_platform_member('support'));
CREATE POLICY platform_members_all ON platform_members
  FOR ALL USING (is_platform_member('mega_admin'));

-- ============================================================
-- 2. Plans and limits
-- ============================================================
CREATE TABLE IF NOT EXISTS plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS plan_limits (
  plan_id UUID PRIMARY KEY REFERENCES plans(id) ON DELETE CASCADE,
  max_users INTEGER NOT NULL DEFAULT 5,
  max_channels INTEGER NOT NULL DEFAULT 1,
  max_automations INTEGER NOT NULL DEFAULT 10,
  max_contacts INTEGER NOT NULL DEFAULT 1000,
  max_ai_tokens_monthly INTEGER NOT NULL DEFAULT 100000,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE plan_limits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS plans_select ON plans;
DROP POLICY IF EXISTS plans_admin ON plans;
CREATE POLICY plans_select ON plans FOR SELECT USING (TRUE);
CREATE POLICY plans_admin ON plans FOR ALL USING (is_platform_member('mega_admin'));

DROP POLICY IF EXISTS plan_limits_select ON plan_limits;
DROP POLICY IF EXISTS plan_limits_admin ON plan_limits;
CREATE POLICY plan_limits_select ON plan_limits FOR SELECT USING (TRUE);
CREATE POLICY plan_limits_admin ON plan_limits FOR ALL USING (is_platform_member('mega_admin'));

-- Seed default plans if table is empty
INSERT INTO plans (code, name, description, is_active)
VALUES
  ('starter', 'Woodesk Starter', 'Plano de entrada para corretores autônomos e pequenas equipes.', TRUE),
  ('pro', 'Woodesk Pro', 'Plano profissional com multi-canais, automações avançadas e IA.', TRUE),
  ('enterprise', 'Woodesk Enterprise', 'Operação imobiliária de grande porte com limites personalizados.', TRUE)
ON CONFLICT (code) DO NOTHING;

INSERT INTO plan_limits (plan_id, max_users, max_channels, max_automations, max_contacts, max_ai_tokens_monthly)
SELECT id, 3, 1, 5, 1000, 50000 FROM plans WHERE code = 'starter'
ON CONFLICT (plan_id) DO NOTHING;

INSERT INTO plan_limits (plan_id, max_users, max_channels, max_automations, max_contacts, max_ai_tokens_monthly)
SELECT id, 10, 3, 25, 10000, 250000 FROM plans WHERE code = 'pro'
ON CONFLICT (plan_id) DO NOTHING;

INSERT INTO plan_limits (plan_id, max_users, max_channels, max_automations, max_contacts, max_ai_tokens_monthly)
SELECT id, 50, 10, 100, 100000, 1000000 FROM plans WHERE code = 'enterprise'
ON CONFLICT (plan_id) DO NOTHING;

-- ============================================================
-- 3. Subscriptions (tenant plan binding)
-- ============================================================
CREATE TABLE IF NOT EXISTS subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  plan_id UUID NOT NULL REFERENCES plans(id),
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'trial', 'past_due', 'suspended', 'canceled')),
  current_period_start TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  current_period_end TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 days'),
  cancel_at_period_end BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT subscriptions_account_id_key UNIQUE (account_id)
);

ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS subscriptions_select ON subscriptions;
DROP POLICY IF EXISTS subscriptions_admin ON subscriptions;

CREATE POLICY subscriptions_select ON subscriptions
  FOR SELECT USING (is_account_member(account_id) OR is_platform_member('support'));

CREATE POLICY subscriptions_admin ON subscriptions
  FOR ALL USING (is_platform_member('mega_admin'));

-- ============================================================
-- 4. Usage counters (metered consumption)
-- ============================================================
CREATE TABLE IF NOT EXISTS usage_counters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  metric TEXT NOT NULL,
  period_key TEXT NOT NULL,
  count BIGINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT usage_counters_account_metric_period_key UNIQUE (account_id, metric, period_key)
);

CREATE INDEX IF NOT EXISTS idx_usage_counters_account ON usage_counters(account_id);

ALTER TABLE usage_counters ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS usage_counters_select ON usage_counters;
DROP POLICY IF EXISTS usage_counters_admin ON usage_counters;

CREATE POLICY usage_counters_select ON usage_counters
  FOR SELECT USING (is_account_member(account_id) OR is_platform_member('support'));

CREATE POLICY usage_counters_admin ON usage_counters
  FOR ALL USING (is_platform_member('mega_admin'));

-- ============================================================
-- 5. Audit log
-- ============================================================
CREATE TABLE IF NOT EXISTS audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID REFERENCES accounts(id) ON DELETE SET NULL,
  actor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT,
  details JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_log_account ON audit_log(account_id);
CREATE INDEX IF NOT EXISTS idx_audit_log_created_at ON audit_log(created_at DESC);

ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS audit_log_select ON audit_log;
DROP POLICY IF EXISTS audit_log_insert ON audit_log;

CREATE POLICY audit_log_select ON audit_log
  FOR SELECT USING (
    (account_id IS NOT NULL AND is_account_member(account_id, 'admin'))
    OR is_platform_member('support')
  );

CREATE POLICY audit_log_insert ON audit_log
  FOR INSERT WITH CHECK (
    (account_id IS NOT NULL AND is_account_member(account_id, 'admin'))
    OR is_platform_member('support')
  );
