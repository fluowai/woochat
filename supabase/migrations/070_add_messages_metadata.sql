-- ============================================================
-- 070_add_messages_metadata.sql
-- Add metadata jsonb column to public.messages for rich payload data
-- (audio transcription, whatsapp engine metadata, pushName, etc.)
-- ============================================================

ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS metadata JSONB DEFAULT '{}'::jsonb;

-- Create GIN index on metadata for fast queries if filtered
CREATE INDEX IF NOT EXISTS idx_messages_metadata ON public.messages USING gin (metadata);
