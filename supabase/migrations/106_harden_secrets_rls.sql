-- Migration 106: Harden secrets and engine tables
--
-- The Woodesk engine tables are read and written only by server-side code
-- using the service-role key (see src/lib/engine/client.ts and
-- src/app/api/engine/**). The broad member policies introduced in 086 let
-- any authenticated member read api_token, webhook_secret, sso_secret and
-- inbound_webhook_token through PostgREST. Remove those grants entirely:
-- the service role bypasses RLS, so server-side flows keep working.

DROP POLICY IF EXISTS "Users can manage their account woodesk configs" ON woodesk_engine_configs;
DROP POLICY IF EXISTS "Users can manage their account flow bindings" ON woodesk_flow_bindings;
DROP POLICY IF EXISTS "Users can view their account engine logs" ON woodesk_engine_logs;

REVOKE ALL ON TABLE woodesk_engine_configs FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE woodesk_flow_bindings FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE woodesk_engine_logs FROM PUBLIC, anon, authenticated;

GRANT ALL ON TABLE woodesk_engine_configs TO service_role;
GRANT ALL ON TABLE woodesk_flow_bindings TO service_role;
GRANT ALL ON TABLE woodesk_engine_logs TO service_role;

-- 095 created this policy without an IF NOT EXISTS guard. Recreate it
-- idempotently so replaying migrations does not fail with 42710.
DROP POLICY IF EXISTS pix_payments_member_select ON pix_payments;
CREATE POLICY pix_payments_member_select ON pix_payments
  FOR SELECT USING (is_account_member(account_id));
