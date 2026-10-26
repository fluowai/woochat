-- ============================================================
-- 066_trigger_sync_conversation_on_message.sql
-- Automatically updates conversation state (last_message_text,
-- last_message_at, updated_at, unread_count, waiting_since)
-- whenever ANY message is inserted into public.messages.
--
-- This guarantees 100% reliable real-time updates via Supabase
-- Realtime postgres_changes even if webhook or API callers
-- do not manually update the conversations table.
-- ============================================================

CREATE OR REPLACE FUNCTION public.fn_sync_conversation_on_message()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_preview text;
BEGIN
  v_preview := COALESCE(
    NULLIF(TRIM(NEW.content_text), ''),
    CASE 
      WHEN NEW.content_type IS NOT NULL AND NEW.content_type != 'text' THEN '[' || NEW.content_type || ']'
      ELSE 'Mensagem'
    END
  );

  UPDATE public.conversations
  SET 
    last_message_text = v_preview,
    last_message_at = COALESCE(NEW.created_at, NOW()),
    updated_at = NOW(),
    unread_count = CASE 
      WHEN NEW.sender_type = 'customer' THEN COALESCE(unread_count, 0) + 1
      ELSE unread_count
    END,
    waiting_since = CASE
      WHEN NEW.sender_type = 'customer' THEN COALESCE(waiting_since, NOW())
      ELSE waiting_since
    END
  WHERE id = NEW.conversation_id;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_messages_update_conversation ON public.messages;
CREATE TRIGGER trg_messages_update_conversation
AFTER INSERT ON public.messages
FOR EACH ROW
EXECUTE FUNCTION public.fn_sync_conversation_on_message();
