-- ============================================================
-- 108_niche_presets_and_account_modules
--
-- Additive, idempotent migration enabling niche-based automatic
-- module activation at signup/provisioning while keeping legacy
-- accounts and plan entitlements 100% compatible.
-- ============================================================

-- 1. Expand accounts.segment CHECK constraint to all 11 niches
ALTER TABLE accounts
  DROP CONSTRAINT IF EXISTS accounts_segment_check;
ALTER TABLE accounts
  ADD CONSTRAINT accounts_segment_check
  CHECK (segment IN (
    'imobiliarias',
    'clinicas',
    'advocacia',
    'automotivo',
    'barbearia',
    'home_care',
    'vendas_b2b',
    'servicos',
    'infoprodutos',
    'comercio_local',
    'generico'
  ));

-- 2. Track whether niche onboarding was explicitly completed
ALTER TABLE accounts
  ADD COLUMN IF NOT EXISTS onboarding_completed_at TIMESTAMPTZ;

-- Backfill existing accounts so legacy tenants never get an unexpected modal
UPDATE accounts
SET onboarding_completed_at = COALESCE(created_at, NOW())
WHERE onboarding_completed_at IS NULL;

-- 3. Add missing menu module codes (`tasks`, `calls`) and expand vertical_records
INSERT INTO modules (code, name, description, category, is_active, is_core, sort_order)
VALUES
  ('tasks', 'Tarefas e Follow-up', 'Lembretes e tarefas operacionais vinculadas a contatos e negócios.', 'core', TRUE, FALSE, 25),
  ('calls', 'Chamadas e Voz', 'Atendimento por voz e softphone integrado.', 'channels', TRUE, FALSE, 145)
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  category = EXCLUDED.category,
  is_active = EXCLUDED.is_active,
  sort_order = EXCLUDED.sort_order,
  updated_at = NOW();

INSERT INTO plan_modules (plan_id, module_id, enabled)
SELECT
  p.id,
  m.id,
  CASE
    WHEN m.code = 'tasks' THEN TRUE
    WHEN m.code = 'calls' THEN (p.code <> 'starter')
    ELSE TRUE
  END
FROM plans p
JOIN modules m ON m.code IN ('tasks', 'calls')
ON CONFLICT (plan_id, module_id) DO NOTHING;

ALTER TABLE vertical_records
  DROP CONSTRAINT IF EXISTS vertical_records_module_code_check;
ALTER TABLE vertical_records
  ADD CONSTRAINT vertical_records_module_code_check
  CHECK (module_code IN (
    'real_estate',
    'medical_clinic',
    'legal_services',
    'automotive',
    'barbershop',
    'construction_store'
  ));

-- 4. Per-account active modules (experience layer on top of plan_modules)
CREATE TABLE IF NOT EXISTS account_modules (
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  module_code TEXT NOT NULL REFERENCES modules(code) ON DELETE CASCADE,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  source TEXT NOT NULL DEFAULT 'preset' CHECK (source IN ('preset', 'manual', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (account_id, module_code)
);

CREATE INDEX IF NOT EXISTS idx_account_modules_account_enabled
  ON account_modules(account_id, enabled);

DROP TRIGGER IF EXISTS set_updated_at ON account_modules;
CREATE TRIGGER set_updated_at BEFORE UPDATE ON account_modules
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE account_modules ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS account_modules_select ON account_modules;
DROP POLICY IF EXISTS account_modules_insert ON account_modules;
DROP POLICY IF EXISTS account_modules_update ON account_modules;
DROP POLICY IF EXISTS account_modules_delete ON account_modules;

CREATE POLICY account_modules_select ON account_modules
  FOR SELECT USING (is_account_member(account_id));
CREATE POLICY account_modules_insert ON account_modules
  FOR INSERT WITH CHECK (is_account_member(account_id, 'admin'));
CREATE POLICY account_modules_update ON account_modules
  FOR UPDATE USING (is_account_member(account_id, 'admin'))
  WITH CHECK (is_account_member(account_id, 'admin'));
CREATE POLICY account_modules_delete ON account_modules
  FOR DELETE USING (is_account_member(account_id, 'admin'));

-- 5. Helper function to apply a niche's preset modules to an account
CREATE OR REPLACE FUNCTION public.apply_niche_module_preset(
  p_account_id UUID,
  p_segment TEXT,
  p_preserve_manual BOOLEAN DEFAULT FALSE
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_segment TEXT;
  v_enabled_codes TEXT[];
BEGIN
  v_segment := CASE LOWER(BTRIM(COALESCE(p_segment, '')))
    WHEN 'imobiliarias' THEN 'imobiliarias'
    WHEN 'clinicas' THEN 'clinicas'
    WHEN 'advocacia' THEN 'advocacia'
    WHEN 'automotivo' THEN 'automotivo'
    WHEN 'barbearia' THEN 'barbearia'
    WHEN 'home_care' THEN 'home_care'
    WHEN 'vendas_b2b' THEN 'vendas_b2b'
    WHEN 'servicos' THEN 'servicos'
    WHEN 'infoprodutos' THEN 'infoprodutos'
    WHEN 'comercio_local' THEN 'comercio_local'
    ELSE 'generico'
  END;

  v_enabled_codes := CASE v_segment
    WHEN 'imobiliarias' THEN ARRAY['crm','inbox','tasks','ai_agents','automations','broadcasts','real_estate','whatsapp_meta','whatsapp_qr']
    WHEN 'clinicas' THEN ARRAY['crm','inbox','tasks','ai_agents','automations','broadcasts','medical_clinic','whatsapp_meta','whatsapp_qr']
    WHEN 'advocacia' THEN ARRAY['crm','inbox','tasks','ai_agents','automations','legal_services','whatsapp_meta','whatsapp_qr']
    WHEN 'automotivo' THEN ARRAY['crm','inbox','tasks','automations','broadcasts','automotive','whatsapp_meta','whatsapp_qr']
    WHEN 'barbearia' THEN ARRAY['crm','inbox','ai_agents','automations','broadcasts','barbershop','whatsapp_meta','whatsapp_qr']
    WHEN 'home_care' THEN ARRAY['crm','inbox','tasks','ai_agents','automations','whatsapp_meta','whatsapp_qr']
    WHEN 'vendas_b2b' THEN ARRAY['crm','inbox','tasks','prospecting','cadences','radar_cnpj','calls','ai_agents','automations','flows','whatsapp_meta','whatsapp_qr']
    WHEN 'servicos' THEN ARRAY['crm','inbox','tasks','ai_agents','automations','broadcasts','whatsapp_meta','whatsapp_qr']
    WHEN 'infoprodutos' THEN ARRAY['crm','inbox','flows','broadcasts','automations','ai_agents','whatsapp_meta','whatsapp_qr']
    WHEN 'comercio_local' THEN ARRAY['crm','inbox','ai_agents','automations','broadcasts','whatsapp_meta','whatsapp_qr']
    ELSE ARRAY['crm','inbox','tasks','ai_agents','automations','whatsapp_meta','whatsapp_qr']
  END;

  INSERT INTO public.account_modules (account_id, module_code, enabled, source)
  SELECT
    p_account_id,
    m.code,
    (m.is_core OR m.code = ANY(v_enabled_codes)),
    'preset'
  FROM public.modules m
  WHERE m.is_active = TRUE
  ON CONFLICT (account_id, module_code) DO UPDATE
    SET enabled = EXCLUDED.enabled,
        source = 'preset',
        updated_at = NOW()
    WHERE NOT (p_preserve_manual AND account_modules.source = 'manual');
END;
$$;

ALTER FUNCTION public.apply_niche_module_preset(UUID, TEXT, BOOLEAN) OWNER TO postgres;

-- 6. Update handle_new_user() to capture company_name + niche segment from signup metadata
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP FUNCTION IF EXISTS public.handle_new_user();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_full_name TEXT;
  v_company_name TEXT;
  v_raw_segment TEXT;
  v_segment TEXT;
  v_onboarding_at TIMESTAMPTZ;
  v_account_id UUID;
BEGIN
  v_full_name := COALESCE(NEW.raw_user_meta_data->>'full_name', '');
  v_company_name := NULLIF(BTRIM(COALESCE(NEW.raw_user_meta_data->>'company_name', '')), '');
  v_raw_segment := LOWER(BTRIM(COALESCE(NEW.raw_user_meta_data->>'segment', '')));

  IF v_raw_segment IN (
    'imobiliarias',
    'clinicas',
    'advocacia',
    'automotivo',
    'barbearia',
    'home_care',
    'vendas_b2b',
    'servicos',
    'infoprodutos',
    'comercio_local',
    'generico'
  ) THEN
    v_segment := v_raw_segment;
    v_onboarding_at := NOW();
  ELSE
    v_segment := 'generico';
    v_onboarding_at := NULL;
  END IF;

  INSERT INTO public.accounts (name, owner_user_id, segment, onboarding_completed_at)
  VALUES (
    COALESCE(v_company_name, NULLIF(v_full_name, ''), NEW.email, 'My account'),
    NEW.id,
    v_segment,
    v_onboarding_at
  )
  RETURNING id INTO v_account_id;

  INSERT INTO public.profiles (user_id, full_name, email, account_id, account_role)
  VALUES (NEW.id, v_full_name, NEW.email, v_account_id, 'owner');

  IF v_onboarding_at IS NOT NULL THEN
    PERFORM public.apply_niche_module_preset(v_account_id, v_segment, FALSE);
  END IF;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'Failed to bootstrap account/profile for user %: %', NEW.id, SQLERRM;
  RETURN NEW;
END;
$$;

ALTER FUNCTION public.handle_new_user() OWNER TO postgres;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
