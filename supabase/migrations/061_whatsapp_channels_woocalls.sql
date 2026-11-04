-- ============================================================
-- 061_whatsapp_channels_woocalls.sql
-- Allow 'woocalls' provider in whatsapp_channels and add voice line flag
-- ============================================================

ALTER TABLE whatsapp_channels DROP CONSTRAINT IF EXISTS whatsapp_channels_provider_check;
ALTER TABLE whatsapp_channels ADD CONSTRAINT whatsapp_channels_provider_check 
  CHECK (provider IN ('meta', 'evolution', 'wuzapi', 'wa-akg', 'woohub', 'woocalls'));

-- Flag indicating whether this WhatsApp line is allocated as the primary voice line for WooCalls VoIP
ALTER TABLE whatsapp_channels 
  ADD COLUMN IF NOT EXISTS is_voice_allocated BOOLEAN DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_whatsapp_channels_voice 
  ON whatsapp_channels(account_id, is_voice_allocated);
