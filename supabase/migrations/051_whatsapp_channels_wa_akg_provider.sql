-- ============================================================
-- 051_whatsapp_channels_wa_akg_provider.sql
-- Allow 'wa-akg' and 'woohub' provider in whatsapp_channels
-- ============================================================

ALTER TABLE whatsapp_channels DROP CONSTRAINT IF EXISTS whatsapp_channels_provider_check;
ALTER TABLE whatsapp_channels ADD CONSTRAINT whatsapp_channels_provider_check CHECK (provider IN ('meta', 'evolution', 'wuzapi', 'wa-akg', 'woohub'));
