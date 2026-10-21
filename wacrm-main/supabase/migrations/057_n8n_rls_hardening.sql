-- ============================================================
-- 057_n8n_rls_hardening.sql — column-level secrets for n8n.
--
-- Two columns hold encrypted credentials:
--
--   n8n_connections.api_key_enc            the n8n API key
--   n8n_workflows.webhook_header_value_enc the custom header secret
--
-- The row policies scope both tables by account, but that is not
-- enough: the SELECT policy on `n8n_connections` lets any MEMBER of
-- the account read the row, and PostgREST lets the browser ask for
-- any column. So a viewer could pull the CIPHERTEXT of a live bearer
-- credential straight out of the browser console.
--
-- The blanket table-level SELECT is therefore taken away from the
-- browser roles and given back column by column, for the columns
-- that are safe to read. A column-level REVOKE alone would NOT do:
-- PostgreSQL ADDS table-level and column-level privileges, so the
-- table-level SELECT would keep granting the secret column.
--
-- The write privileges (INSERT/UPDATE/DELETE) stay with `authenticated`
-- — the RLS policies already limit them to admins — and the server
-- reads the two credential columns with the service-role client.
--
-- Idempotent — safe to run multiple times.
-- ============================================================

-- ------------------------------------------------------------
-- n8n_connections
-- ------------------------------------------------------------
REVOKE SELECT ON n8n_connections FROM anon, authenticated;

GRANT SELECT (
  id,
  account_id,
  base_url,
  webhook_base_url,
  is_active,
  last_verified_at,
  last_error,
  created_at,
  updated_at
) ON n8n_connections TO authenticated;

-- Nothing in the browser talks to this table unauthenticated.
REVOKE ALL ON n8n_connections FROM anon;

-- ------------------------------------------------------------
-- n8n_workflows
-- ------------------------------------------------------------
REVOKE SELECT ON n8n_workflows FROM anon, authenticated;

GRANT SELECT (
  id,
  account_id,
  connection_id,
  created_by,
  workflow_id,
  name,
  is_active,
  trigger_type,
  trigger_path,
  trigger_method,
  webhook_header_name,
  events,
  is_enabled,
  last_triggered_at,
  trigger_count,
  failure_count,
  created_at,
  updated_at
) ON n8n_workflows TO authenticated;

REVOKE ALL ON n8n_workflows FROM anon;
