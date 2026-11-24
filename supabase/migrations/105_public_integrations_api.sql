-- Public API access for the encrypted tenant integration registry.
-- The scope is stored in api_keys.scopes (free text[]), so this migration
-- documents the contract without changing existing key rows.
--
-- integrations:manage grants CRUD over integration metadata and secrets.
-- Responses never include decrypted credentials.
COMMENT ON TABLE public.tenant_integrations IS
  'Encrypted per-account integrations. Public API scope: integrations:manage.';
