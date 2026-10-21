-- ============================================================
-- 054_whatsapp_config_app_secret.sql
-- Add encrypted app_secret to whatsapp_config for Meta webhook verification via UI
-- ============================================================

ALTER TABLE whatsapp_config ADD COLUMN IF NOT EXISTS app_secret TEXT;

COMMENT ON COLUMN whatsapp_config.app_secret IS
  'Encrypted Meta App Secret (AES-256-GCM) configured via Settings UI for HMAC webhook signature verification.';
