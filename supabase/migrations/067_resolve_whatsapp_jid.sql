-- ============================================================
-- 067_resolve_whatsapp_jid.sql
-- Resolves any phone number (including Brazilian 9th digit variations)
-- to its true canonical WhatsApp JID based on registered woohub contacts
-- and historical inbound messages.
-- ============================================================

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

    -- 1. Check if alternate or current exists in woohub."Contact" with name or notify
    SELECT jid INTO v_canonical
    FROM woohub."Contact"
    WHERE jid IN (v_digits || '@s.whatsapp.net', v_alternate || '@s.whatsapp.net')
      AND (notify IS NOT NULL OR name IS NOT NULL OR "remoteJidAlt" IS NOT NULL)
    LIMIT 1;

    IF v_canonical IS NOT NULL THEN
      RETURN v_canonical;
    END IF;

    -- 2. Check if alternate or current has inbound messages fromMe = false
    SELECT "remoteJid" INTO v_canonical
    FROM woohub."Message"
    WHERE "remoteJid" IN (v_digits || '@s.whatsapp.net', v_alternate || '@s.whatsapp.net')
      AND "fromMe" = false
    ORDER BY "timestamp" DESC
    LIMIT 1;

    IF v_canonical IS NOT NULL THEN
      RETURN v_canonical;
    END IF;
  END IF;

  RETURN v_digits || '@s.whatsapp.net';
END;
$$;
