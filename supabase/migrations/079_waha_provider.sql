-- Enable WAHA as the QR-based WhatsApp provider.
-- Legacy connectors (Evolution/Wuzapi) are no longer supported by the active
-- provider registry. Preserve their stored configuration as Meta rows before
-- tightening the constraint; otherwise a clean replay or an existing tenant
-- with legacy data fails while recreating the check constraint.
UPDATE whatsapp_config
SET provider = 'meta'
WHERE provider NOT IN ('meta', 'waha');

UPDATE whatsapp_channels
SET provider = 'meta'
WHERE provider NOT IN ('meta', 'waha');

ALTER TABLE whatsapp_config DROP CONSTRAINT IF EXISTS whatsapp_config_provider_check;
ALTER TABLE whatsapp_config ADD CONSTRAINT whatsapp_config_provider_check CHECK (provider IN ('meta', 'waha'));

ALTER TABLE whatsapp_channels DROP CONSTRAINT IF EXISTS whatsapp_channels_provider_check;
ALTER TABLE whatsapp_channels ADD CONSTRAINT whatsapp_channels_provider_check CHECK (provider IN ('meta', 'waha'));

CREATE INDEX IF NOT EXISTS idx_whatsapp_channels_waha_session
  ON whatsapp_channels(provider, phone_number_id)
  WHERE provider = 'waha';
