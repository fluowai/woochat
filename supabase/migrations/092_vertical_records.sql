-- 092_vertical_records
-- Generic tenant-scoped records for the first vertical MVP. Domain-specific
-- tables can be introduced later without changing the module contract.

CREATE TABLE IF NOT EXISTS vertical_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  module_code TEXT NOT NULL CHECK (module_code IN ('real_estate', 'medical_clinic', 'legal_services', 'automotive')),
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vertical_records_account_module
  ON vertical_records(account_id, module_code, created_at DESC);

ALTER TABLE vertical_records ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS vertical_records_member_select ON vertical_records;
DROP POLICY IF EXISTS vertical_records_member_insert ON vertical_records;
DROP POLICY IF EXISTS vertical_records_member_update ON vertical_records;
DROP POLICY IF EXISTS vertical_records_member_delete ON vertical_records;
CREATE POLICY vertical_records_member_select ON vertical_records FOR SELECT USING (is_account_member(account_id));
CREATE POLICY vertical_records_member_insert ON vertical_records FOR INSERT WITH CHECK (is_account_member(account_id, 'agent'));
CREATE POLICY vertical_records_member_update ON vertical_records FOR UPDATE USING (is_account_member(account_id, 'agent')) WITH CHECK (is_account_member(account_id, 'agent'));
CREATE POLICY vertical_records_member_delete ON vertical_records FOR DELETE USING (is_account_member(account_id, 'admin'));
