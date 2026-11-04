-- ============================================================
-- 069_whatsmeow_provider.sql
-- Enables 'whatsmeow' provider in whatsapp_channels and whatsapp_config
-- ============================================================

-- 1. whatsapp_channels provider check
ALTER TABLE public.whatsapp_channels
  DROP CONSTRAINT IF EXISTS whatsapp_channels_provider_check;

ALTER TABLE public.whatsapp_channels
  ADD CONSTRAINT whatsapp_channels_provider_check
  CHECK (provider IN ('meta', 'evolution', 'wuzapi', 'wa-akg', 'woohub', 'woocalls', 'whatsmeow'));

-- 2. whatsapp_config provider check
ALTER TABLE public.whatsapp_config
  DROP CONSTRAINT IF EXISTS whatsapp_config_provider_check;

ALTER TABLE public.whatsapp_config
  ADD CONSTRAINT whatsapp_config_provider_check
  CHECK (provider IN ('meta', 'evolution', 'wuzapi', 'wa-akg', 'woohub', 'woocalls', 'whatsmeow'));

-- 3. Ensure unique index on public.contacts for account_id and phone
CREATE INDEX IF NOT EXISTS idx_contacts_account_phone ON public.contacts (account_id, phone);

-- 4. Update fn_resolve_whatsapp_jid to also check public.contacts and public.messages
CREATE OR REPLACE FUNCTION public.fn_resolve_whatsapp_jid(p_phone text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_digits text;
  v_ddd text;
  v_alternate text;
  v_canonical text;
BEGIN
  IF p_phone IS NULL OR p_phone = '' THEN
    RETURN NULL;
  END IF;

  IF p_phone LIKE '%@%' THEN
    RETURN p_phone;
  END IF;

  v_digits := regexp_replace(p_phone, '\D', '', 'g');

  -- Auto-prefix Brazil 55 for national 10 or 11 digits
  IF (length(v_digits) = 10 OR length(v_digits) = 11) AND NOT (v_digits LIKE '55%') THEN
    v_digits := '55' || v_digits;
  END IF;

  -- Brazil 9th digit check (55 + 2 DDD + 8 or 9 digits)
  IF v_digits LIKE '55%' AND (length(v_digits) = 12 OR length(v_digits) = 13) THEN
    v_ddd := substring(v_digits FROM 3 FOR 2);
    
    IF length(v_digits) = 13 AND substring(v_digits FROM 5 FOR 1) = '9' THEN
      -- 13 digits (with 9) -> alternate is 12 digits (without 9)
      v_alternate := '55' || v_ddd || substring(v_digits FROM 6);
    ELSIF length(v_digits) = 12 THEN
      -- 12 digits (without 9) -> alternate is 13 digits (with 9)
      v_alternate := '55' || v_ddd || '9' || substring(v_digits FROM 5);
    END IF;

    -- 1. Check if alternate or current exists in public.contacts with an avatar or name
    SELECT phone INTO v_canonical
    FROM public.contacts
    WHERE phone IN ('+' || v_digits, v_digits, '+' || v_alternate, v_alternate)
      AND name IS NOT NULL AND name != phone
    ORDER BY updated_at DESC
    LIMIT 1;

    IF v_canonical IS NOT NULL THEN
      RETURN regexp_replace(v_canonical, '\D', '', 'g') || '@s.whatsapp.net';
    END IF;

    -- 2. Check if alternate or current has inbound messages
    SELECT m.content_text INTO v_canonical
    FROM public.messages m
    JOIN public.conversations c ON c.id = m.conversation_id
    JOIN public.contacts ct ON ct.id = c.contact_id
    WHERE ct.phone IN ('+' || v_digits, v_digits, '+' || v_alternate, v_alternate)
      AND m.sender_type = 'customer'
    ORDER BY m.created_at DESC
    LIMIT 1;

    IF v_canonical IS NOT NULL THEN
      -- Inbound was matched on contact
      SELECT phone INTO v_canonical
      FROM public.contacts
      WHERE phone IN ('+' || v_digits, v_digits, '+' || v_alternate, v_alternate)
      ORDER BY updated_at DESC
      LIMIT 1;
      RETURN regexp_replace(v_canonical, '\D', '', 'g') || '@s.whatsapp.net';
    END IF;
  END IF;

  RETURN v_digits || '@s.whatsapp.net';
END;
$$;
