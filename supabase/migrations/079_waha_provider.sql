-- Enable WAHA as the QR-based WhatsApp provider.
ALTER TABLE whatsapp_config DROP CONSTRAINT IF EXISTS whatsapp_config_provider_check;
ALTER TABLE whatsapp_config ADD CONSTRAINT whatsapp_config_provider_check CHECK (provider IN ('meta', 'waha'));

ALTER TABLE whatsapp_channels DROP CONSTRAINT IF EXISTS whatsapp_channels_provider_check;
ALTER TABLE whatsapp_channels ADD CONSTRAINT whatsapp_channels_provider_check CHECK (provider IN ('meta', 'waha'));

CREATE INDEX IF NOT EXISTS idx_whatsapp_channels_waha_session
  ON whatsapp_channels(provider, phone_number_id)
  WHERE provider = 'waha';
