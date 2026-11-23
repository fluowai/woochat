-- Hosted white-label domain lifecycle and edge provisioning state.
ALTER TABLE public.tenant_hosts
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('pending', 'active', 'failed', 'disabled'));
ALTER TABLE public.tenant_hosts
  ADD COLUMN IF NOT EXISTS last_error text,
  ADD COLUMN IF NOT EXISTS provisioned_at timestamptz,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS idx_tenant_hosts_reseller_status
  ON public.tenant_hosts(reseller_id, status);

COMMENT ON COLUMN public.tenant_hosts.status IS
  'Edge/TLS lifecycle. active means the hostname is published and ready.';
