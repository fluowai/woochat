-- ============================================================
-- 065_realtime_replica_identity.sql
-- Enables REPLICA IDENTITY FULL for tables with Row Level Security (RLS)
-- published to supabase_realtime.
--
-- Postgres WAL decoders (pgoutput/wal2json) used by Supabase Realtime
-- require REPLICA IDENTITY FULL to evaluate RLS policies on UPDATE/DELETE
-- and include full row data in change payloads.
-- ============================================================

ALTER TABLE IF EXISTS public.conversations REPLICA IDENTITY FULL;
ALTER TABLE IF EXISTS public.messages REPLICA IDENTITY FULL;
ALTER TABLE IF EXISTS public.contacts REPLICA IDENTITY FULL;
ALTER TABLE IF EXISTS public.message_reactions REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables 
    WHERE pubname = 'supabase_realtime' AND tablename = 'contacts'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.contacts;
  END IF;
END $$;
