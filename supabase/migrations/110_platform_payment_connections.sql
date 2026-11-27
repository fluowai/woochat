-- Conexões de pagamento governadas pelo Mega Admin.
-- A conexão da plataforma e a conexão de cada revenda são independentes.
CREATE TABLE IF NOT EXISTS public.platform_payment_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scope_type text NOT NULL CHECK (scope_type IN ('platform', 'reseller')),
  reseller_id uuid REFERENCES public.resellers(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('mercadopago', 'pagbank', 'stone_infinity_pay')),
  environment text NOT NULL DEFAULT 'sandbox' CHECK (environment IN ('sandbox', 'production')),
  credentials_encrypted text NOT NULL,
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'untested' CHECK (status IN ('active', 'untested', 'error', 'disabled')),
  last_tested_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT platform_payment_scope_check CHECK (
    (scope_type = 'platform' AND reseller_id IS NULL) OR
    (scope_type = 'reseller' AND reseller_id IS NOT NULL)
  )
);
CREATE UNIQUE INDEX IF NOT EXISTS platform_payment_connections_platform_key
  ON public.platform_payment_connections(scope_type) WHERE scope_type = 'platform';
CREATE UNIQUE INDEX IF NOT EXISTS platform_payment_connections_reseller_key
  ON public.platform_payment_connections(reseller_id) WHERE scope_type = 'reseller';
CREATE INDEX IF NOT EXISTS platform_payment_connections_status_idx
  ON public.platform_payment_connections(scope_type, status);
DROP TRIGGER IF EXISTS platform_payment_connections_updated_at ON public.platform_payment_connections;
CREATE TRIGGER platform_payment_connections_updated_at BEFORE UPDATE ON public.platform_payment_connections
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
ALTER TABLE public.platform_payment_connections ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS platform_payment_connections_admin ON public.platform_payment_connections;
CREATE POLICY platform_payment_connections_admin ON public.platform_payment_connections
  FOR ALL USING ((SELECT is_platform_member('mega_admin')))
  WITH CHECK ((SELECT is_platform_member('mega_admin')));
