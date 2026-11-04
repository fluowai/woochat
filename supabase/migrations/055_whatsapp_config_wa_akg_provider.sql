-- ============================================================
-- 055_whatsapp_config_wa_akg_provider.sql
-- Allow 'wa-akg' and 'woohub' provider in whatsapp_config
-- ============================================================

ALTER TABLE whatsapp_config DROP CONSTRAINT IF EXISTS whatsapp_config_provider_check;
ALTER TABLE whatsapp_config ADD CONSTRAINT whatsapp_config_provider_check 
  CHECK (provider IN ('meta', 'evolution', 'wuzapi', 'wa-akg', 'woohub'));
