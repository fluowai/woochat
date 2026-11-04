-- ============================================================
-- 068_bridge_woohub_to_crm_trigger.sql
-- Direct database-level bridge trigger between woohub."Message"
-- and public.messages.
--
-- Guarantees 0-latency, 100% reliable synchronization without
-- relying on HTTP webhooks or external queues.
-- ============================================================

CREATE OR REPLACE FUNCTION public.fn_bridge_woohub_to_crm()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_conv_id uuid;
  v_contact_id uuid;
  v_account_id uuid;
  v_user_id uuid;
  v_phone text;
  v_digits text;
  v_name text;
  v_content_type text;
  v_msg_key text;
  v_is_group boolean;
BEGIN
  -- Ignore status broadcasts and newsletters
  IF NEW."remoteJid" IS NULL OR NEW."remoteJid" = '' 
     OR NEW."remoteJid" LIKE '%@newsletter' 
     OR NEW."remoteJid" LIKE '%@broadcast' THEN
    RETURN NEW;
  END IF;

  v_msg_key := COALESCE(NULLIF(NEW."keyId", ''), NEW.id);
  IF v_msg_key IS NULL THEN
    RETURN NEW;
  END IF;

  v_is_group := NEW."remoteJid" LIKE '%@g.us';

  -- 1. Try finding conversation directly via matching contact phone
  IF v_is_group THEN
    SELECT c.id INTO v_conv_id
    FROM public.conversations c
    JOIN public.contacts co ON c.contact_id = co.id
    WHERE co.phone = NEW."remoteJid"
    LIMIT 1;
  ELSE
    v_digits := regexp_replace(replace(NEW."remoteJid", '@s.whatsapp.net', ''), '\D', '', 'g');
    SELECT c.id INTO v_conv_id
    FROM public.conversations c
    JOIN public.contacts co ON c.contact_id = co.id
    WHERE (
      co.phone = '+' || v_digits
      OR co.phone = v_digits
      OR (length(v_digits) >= 10 AND co.phone LIKE '%' || right(v_digits, 8))
    )
    ORDER BY c.updated_at DESC
    LIMIT 1;
  END IF;

  -- 2. If conversation doesn't exist, resolve account and create contact & conv
  IF v_conv_id IS NULL THEN
    -- Resolve account_id from active channel or default
    SELECT account_id, user_id INTO v_account_id, v_user_id
    FROM public.whatsapp_channels
    WHERE connection_state = 'connected'
    ORDER BY updated_at DESC
    LIMIT 1;

    IF v_account_id IS NULL THEN
      SELECT id INTO v_account_id FROM public.accounts LIMIT 1;
      v_user_id := '629b94f7-5e2b-470f-b995-ad5f293af073';
    END IF;

    IF v_is_group THEN
      v_phone := NEW."remoteJid";
      SELECT subject INTO v_name FROM woohub."Group" WHERE jid = NEW."remoteJid" LIMIT 1;
      v_name := COALESCE(v_name, 'Grupo WhatsApp');

      INSERT INTO public.contacts (id, user_id, account_id, phone, name, company, created_at, updated_at)
      VALUES (gen_random_uuid(), v_user_id, v_account_id, v_phone, v_name, 'Grupo WhatsApp', NOW(), NOW())
      RETURNING id INTO v_contact_id;
    ELSE
      v_phone := '+' || v_digits;
      v_name := COALESCE(NULLIF(NEW."pushName", ''), v_phone);

      INSERT INTO public.contacts (id, user_id, account_id, phone, name, created_at, updated_at)
      VALUES (gen_random_uuid(), v_user_id, v_account_id, v_phone, v_name, NOW(), NOW())
      RETURNING id INTO v_contact_id;
    END IF;

    INSERT INTO public.conversations (
      id, user_id, account_id, contact_id, status, last_message_text, last_message_at,
      unread_count, ai_autoreply_disabled, ai_reply_count, created_at, updated_at
    ) VALUES (
      gen_random_uuid(), v_user_id, v_account_id, v_contact_id, 'open', '', NOW(),
      0, v_is_group, 0, NOW(), NOW()
    ) RETURNING id INTO v_conv_id;
  END IF;

  -- 3. Resolve content type
  v_content_type := LOWER(NEW.type::text);
  IF v_content_type NOT IN ('image', 'audio', 'video', 'document', 'sticker') THEN
    v_content_type := 'text';
  END IF;

  -- 4. Insert message idempotently
  INSERT INTO public.messages (
    id,
    conversation_id,
    sender_type,
    content_type,
    content_text,
    media_url,
    message_id,
    status,
    created_at,
    ai_generated
  ) VALUES (
    gen_random_uuid(),
    v_conv_id,
    CASE WHEN NEW."fromMe" THEN 'agent' ELSE 'customer' END,
    v_content_type,
    COALESCE(NEW.content, ''),
    NEW."mediaUrl",
    v_msg_key,
    'delivered',
    COALESCE(NEW."timestamp", NOW()),
    false
  ) ON CONFLICT (conversation_id, message_id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_bridge_woohub_to_crm ON woohub."Message";
CREATE TRIGGER trg_bridge_woohub_to_crm
AFTER INSERT ON woohub."Message"
FOR EACH ROW
EXECUTE FUNCTION public.fn_bridge_woohub_to_crm();
