CREATE TABLE IF NOT EXISTS pix_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  flow_run_id uuid REFERENCES flow_runs(id) ON DELETE SET NULL,
  contact_id uuid REFERENCES contacts(id) ON DELETE SET NULL,
  provider text NOT NULL DEFAULT 'abacatepay',
  provider_billing_id text NOT NULL,
  status text NOT NULL DEFAULT 'PENDING',
  amount_cents integer NOT NULL CHECK (amount_cents > 0),
  currency text NOT NULL DEFAULT 'BRL',
  checkout_url text,
  qr_code_text text,
  qr_code_url text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(provider, provider_billing_id)
);
CREATE INDEX IF NOT EXISTS pix_payments_flow_run_idx ON pix_payments(flow_run_id);
CREATE INDEX IF NOT EXISTS pix_payments_account_status_idx ON pix_payments(account_id, status);
ALTER TABLE pix_payments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS pix_payments_member_select ON pix_payments;
CREATE POLICY pix_payments_member_select ON pix_payments FOR SELECT USING (is_account_member(account_id));
