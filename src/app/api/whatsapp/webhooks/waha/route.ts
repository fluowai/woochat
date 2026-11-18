import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { findExistingContact, isUniqueViolation } from '@/lib/contacts/dedupe';
import { resolveAuditUserId } from '@/lib/api/v1/contacts';
import { handleIncomingLeadReply } from '@/lib/cadences/stop-on-reply';
import { toConnectionState } from '@/app/api/whatsapp/instances/route';
import { wahaSessions } from '@/lib/whatsapp/providers/waha-provider';
import { extensionForMime } from '@/lib/media/filename';

function db() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

function authorized(request: NextRequest) {
  const expected = process.env.WAHA_WEBHOOK_SECRET;
  if (!expected) return process.env.NODE_ENV !== 'production';
  return (
    request.headers.get('x-waha-webhook-secret') === expected ||
    request.nextUrl.searchParams.get('secret') === expected
  );
}

function resolveContentType(
  rawType?: string,
  mimeType?: string,
  hasMedia?: boolean
): 'text' | 'image' | 'video' | 'audio' | 'document' | 'sticker' {
  const t = String(rawType || '').toLowerCase();
  const m = String(mimeType || '').toLowerCase();
  if (t === 'sticker' || m.includes('webp')) return 'sticker';
  if (t === 'image' || m.startsWith('image/')) return 'image';
  if (t === 'video' || m.startsWith('video/')) return 'video';
  if (t === 'audio' || t === 'ptt' || t === 'voice' || m.startsWith('audio/')) {
    return 'audio';
  }
  if (t === 'document' || t === 'file' || hasMedia) return 'document';
  return 'text';
}

const SESSION_STATUS_VALUES = new Set([
  'WORKING',
  'CONNECTED',
  'ONLINE',
  'AUTHENTICATED',
  'STARTING',
  'SCAN_QR_CODE',
  'STOPPED',
  'FAILED',
  'DISCONNECTED',
]);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function resolveSenderIdentity(session: string, message: any) {
  const rawFrom = String(
    message.from || message.chatId || message._data?.key?.remoteJid || ''
  );
  const isGroup = rawFrom.endsWith('@g.us');
  if (isGroup) {
    return { phone: rawFrom, lid: null as string | null, isGroup: true };
  }

  // In WAHA NOWEB (Baileys), when `from` is a Linked Identity (`@lid`),
  // the real phone JID (`@s.whatsapp.net` or `@c.us`) is provided in
  // `_data.key.remoteJidAlt`, `_data.key.participantAlt`, or `remoteJidAlt`.
  const candidates = [
    message._data?.key?.remoteJidAlt,
    message._data?.key?.participantAlt,
    message.remoteJidAlt,
    message.participantAlt,
    message.sender?.id,
    rawFrom,
  ].filter((v): v is string => typeof v === 'string' && v.trim().length > 0);

  const lidCandidate =
    candidates.find((c) => c.endsWith('@lid')) ||
    (rawFrom.endsWith('@lid') ? rawFrom : null);

  let phoneJid = candidates.find(
    (c) =>
      !c.endsWith('@lid') &&
      !c.endsWith('@g.us') &&
      (c.endsWith('@s.whatsapp.net') ||
        c.endsWith('@c.us') ||
        /^\+?\d+$/.test(c.split('@')[0]))
  );

  // If only a @lid was in the webhook payload, ask WAHA's LID mapping endpoint
  if (!phoneJid && lidCandidate && typeof wahaSessions.resolveLid === 'function') {
    const resolved = await wahaSessions
      .resolveLid(session, lidCandidate)
      .catch(() => null);
    if (resolved?.pn) {
      phoneJid = resolved.pn;
    }
  }

  const finalJid = phoneJid || rawFrom;
  const digits = finalJid.split('@')[0].split(':')[0].replace(/\D/g, '');
  return {
    phone: digits,
    lid: lidCandidate ? lidCandidate.trim() : null,
    isGroup: false,
  };
}

async function resolveInboundMediaUrl(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  client: any,
  accountId: string,
  rawMediaUrl: string | null,
  mimeType: string | null,
  externalMessageId: string | null,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  message: any
): Promise<string | null> {
  if (!rawMediaUrl && !message?._data?.message) return null;

  const fileMatch = rawMediaUrl?.match(/\/api\/files\/(.+)$/);
  const proxiedFallback = fileMatch
    ? `/api/whatsapp/media/waha/${fileMatch[1]}`
    : rawMediaUrl;

  // Attempt to mirror the media into Supabase Storage `chat-media` bucket so
  // the browser gets a fast, permanent HTTPS URL without hitting localhost:3000.
  try {
    if (!client.storage || typeof client.storage.from !== 'function') {
      return proxiedFallback;
    }

    let buffer: Buffer | null = null;
    let contentType = mimeType || 'image/jpeg';

    if (rawMediaUrl && typeof wahaSessions.downloadFile === 'function') {
      const downloaded = await wahaSessions
        .downloadFile(rawMediaUrl)
        .catch(() => null);
      if (downloaded?.buffer?.byteLength) {
        buffer = downloaded.buffer;
        contentType = mimeType || downloaded.contentType || contentType;
      }
    }

    // Fallback to embedded base64 jpegThumbnail from Baileys payload if WAHA file download failed
    if (!buffer) {
      const innerMsg = message?._data?.message || {};
      const thumbB64: string | undefined =
        innerMsg?.imageMessage?.jpegThumbnail ||
        innerMsg?.videoMessage?.jpegThumbnail ||
        message?.media?.data;
      if (typeof thumbB64 === 'string' && thumbB64.length > 0) {
        buffer = Buffer.from(
          thumbB64.replace(/^data:[^;]+;base64,/, ''),
          'base64'
        );
        contentType = 'image/jpeg';
      }
    }

    if (buffer && buffer.byteLength > 0) {
      const ext = extensionForMime(contentType);
      const safeId = (externalMessageId || `${Date.now()}`)
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .slice(-40);
      const storagePath = `account-${accountId}/inbound/${safeId}.${ext}`;
      const bucket = client.storage.from('chat-media');
      const { error: uploadErr } = await bucket.upload(storagePath, buffer, {
        contentType,
        cacheControl: '86400',
        upsert: true,
      });
      if (!uploadErr) {
        const { data: pub } = bucket.getPublicUrl(storagePath);
        if (pub?.publicUrl) return pub.publicUrl;
      }
    }
  } catch {
    // Best-effort mirror; fall back to our authenticated WAHA media proxy route
  }

  return proxiedFallback;
}

export async function POST(request: NextRequest) {
  if (!authorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const payload = (await request.json().catch(() => null)) as any;
  if (!payload || typeof payload !== 'object') {
    return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
  }

  // WAHA sends `{ event: "session.status" | "message", session: "...", me: { id: "55...@c.us", pushName: "..." }, payload: { ... } }`.
  const eventName =
    typeof payload.event === 'string' ? payload.event : undefined;
  const inner =
    payload.payload && typeof payload.payload === 'object'
      ? payload.payload
      : payload.event && typeof payload.event === 'object'
        ? payload.event
        : payload;

  const session = String(
    payload.session || inner.session || inner.name || 'default'
  );

  const client = db();
  const { data: channel } = await client
    .from('whatsapp_channels')
    .select('id,account_id,user_id,name,waba_id,connection_state')
    .eq('provider', 'waha')
    .eq('phone_number_id', session)
    .maybeSingle();

  if (!channel) {
    return NextResponse.json({ accepted: true, ignored: 'unknown_session' });
  }

  // Extract the connected instance's own real phone number from `payload.me.id` (e.g. "554991439451@c.us")
  const meRawId = String(payload.me?.id || inner.me?.id || '');
  const mePhoneDigits =
    meRawId && !meRawId.endsWith('@lid')
      ? meRawId.split('@')[0].split(':')[0].replace(/\D/g, '')
      : '';

  // 1. Session status update
  const rawStatus = String(inner.status || payload.status || '').toUpperCase();
  const isStatusEvent =
    eventName === 'session.status' ||
    (rawStatus && SESSION_STATUS_VALUES.has(rawStatus) && !inner.from);

  if (isStatusEvent && rawStatus) {
    const connectionState = toConnectionState(rawStatus);
    await client
      .from('whatsapp_channels')
      .update({
        connection_state: connectionState,
        ...(mePhoneDigits ? { waba_id: mePhoneDigits } : {}),
        last_error:
          connectionState === 'error'
            ? JSON.stringify(payload).slice(0, 1000)
            : null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', channel.id);
  }

  // 2. Inbound message processing
  const message =
    inner.message && typeof inner.message === 'object' ? inner.message : inner;
  const fromMe = Boolean(message.fromMe);
  const rawChatId =
    message.from || message.chatId || (fromMe ? message.to : null);
  const text: string | null =
    message.body ||
    message.text?.body ||
    message.caption ||
    message._data?.message?.imageMessage?.caption ||
    message._data?.message?.videoMessage?.caption ||
    message._data?.message?.documentMessage?.caption ||
    null;
  const mediaObj =
    message.media && typeof message.media === 'object' ? message.media : null;
  const rawMediaUrl: string | null =
    mediaObj?.url || message.mediaUrl || message.media_url || null;
  const hasMedia = Boolean(message.hasMedia || rawMediaUrl);

  if (
    rawChatId &&
    String(rawChatId) !== 'status@broadcast' &&
    !fromMe &&
    (text || hasMedia)
  ) {
    // Receiving an inbound message proves this WAHA instance is connected
    if (
      channel.connection_state !== 'connected' ||
      (mePhoneDigits && channel.waba_id !== mePhoneDigits)
    ) {
      await client
        .from('whatsapp_channels')
        .update({
          connection_state: 'connected',
          ...(mePhoneDigits ? { waba_id: mePhoneDigits } : {}),
          last_error: null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', channel.id);
    }

    const { phone, lid, isGroup } = await resolveSenderIdentity(
      session,
      message
    );

    if (!phone) {
      return NextResponse.json({ accepted: true, ignored: 'empty_phone' });
    }

    let ownerUserId: string | null = channel.user_id || null;
    if (!ownerUserId) {
      ownerUserId = await resolveAuditUserId(client, channel.account_id).catch(
        () => null
      );
    }
    if (!ownerUserId) {
      return NextResponse.json(
        { error: 'Unable to resolve account owner user_id' },
        { status: 500 }
      );
    }

    // Customer's real name (`_data.pushName` in NOWEB/Baileys, `notifyName` in WEBJS).
    // NEVER use `payload.me.pushName` (that is the connected instance's own name!).
    const customerName: string =
      message._data?.pushName ||
      message._data?.notifyName ||
      message.notifyName ||
      message.pushName ||
      message.sender?.pushname ||
      message.sender?.name ||
      phone;

    const mePushName = String(payload.me?.pushName || '').trim();
    const lidDigits = lid ? lid.split('@')[0].replace(/\D/g, '') : '';

    // Resolve or create Contact (also auto-healing any contact previously created with @lid digits)
    let contactId: string | null = null;
    let existingContact = isGroup
      ? await client
          .from('contacts')
          .select('id,name,phone')
          .eq('account_id', channel.account_id)
          .eq('phone', phone)
          .limit(1)
          .maybeSingle()
          .then((r) => r.data)
      : await findExistingContact(client, channel.account_id, phone).catch(
          () => null
        );

    if (!existingContact && lidDigits && lidDigits !== phone) {
      existingContact = await findExistingContact(
        client,
        channel.account_id,
        lidDigits
      ).catch(() => null);
    }

    if (existingContact?.id) {
      contactId = existingContact.id;
      const shouldUpdatePhone =
        existingContact.phone &&
        lidDigits &&
        existingContact.phone === lidDigits &&
        phone !== lidDigits;
      const shouldUpdateName =
        customerName &&
        customerName !== phone &&
        (!existingContact.name ||
          existingContact.name === existingContact.phone ||
          existingContact.name === lidDigits ||
          (mePushName && existingContact.name === mePushName));

      if (shouldUpdatePhone || shouldUpdateName) {
        await client
          .from('contacts')
          .update({
            ...(shouldUpdatePhone ? { phone } : {}),
            ...(shouldUpdateName ? { name: customerName } : {}),
            updated_at: new Date().toISOString(),
          })
          .eq('id', existingContact.id);
      }
    } else {
      const { data: createdContact, error: contactErr } = await client
        .from('contacts')
        .insert({
          account_id: channel.account_id,
          user_id: ownerUserId,
          phone,
          name: customerName,
        })
        .select('id')
        .single();

      if (createdContact?.id) {
        contactId = createdContact.id;
      } else if (isUniqueViolation(contactErr)) {
        const raced = await findExistingContact(
          client,
          channel.account_id,
          phone
        ).catch(() => null);
        contactId = raced?.id ?? null;
      }
    }

    if (!contactId) {
      return NextResponse.json(
        { error: 'Failed to resolve contact' },
        { status: 500 }
      );
    }

    const contentType = resolveContentType(
      message.type,
      mediaObj?.mimetype,
      hasMedia
    );
    const previewText = text || `[${contentType}]`;
    const nowIso = new Date().toISOString();

    // Resolve or create Conversation (linked to channel.id)
    let conversationId: string | null = null;
    const { data: existingConvRows } = await client
      .from('conversations')
      .select('id,unread_count')
      .eq('account_id', channel.account_id)
      .eq('contact_id', contactId)
      .order('created_at', { ascending: true })
      .limit(1);

    const existingConv = existingConvRows?.[0];
    if (existingConv?.id) {
      conversationId = existingConv.id;
      await client
        .from('conversations')
        .update({
          status: 'open',
          channel_id: channel.id,
          last_message_text: previewText,
          last_message_at: nowIso,
          updated_at: nowIso,
        })
        .eq('id', conversationId);
    } else {
      const { data: createdConv } = await client
        .from('conversations')
        .insert({
          account_id: channel.account_id,
          user_id: ownerUserId,
          contact_id: contactId,
          channel_id: channel.id,
          status: 'open',
          last_message_text: previewText,
          last_message_at: nowIso,
          unread_count: 1,
        })
        .select('id')
        .single();
      conversationId = createdConv?.id ?? null;
    }

    if (conversationId) {
      const externalMessageId = message.id ? String(message.id) : null;
      const finalMediaUrl = hasMedia
        ? await resolveInboundMediaUrl(
            client,
            channel.account_id,
            rawMediaUrl,
            mediaObj?.mimetype || null,
            externalMessageId,
            message
          )
        : null;

      const msgRow = {
        conversation_id: conversationId,
        sender_type: 'customer' as const,
        content_type: contentType,
        content_text: text,
        media_url: finalMediaUrl,
        media_type: mediaObj?.mimetype || null,
        message_id: externalMessageId,
        status: 'delivered' as const,
        metadata: {
          ...payload,
          waha_session: session,
          channel_id: channel.id,
          channel_name: channel.name,
          resolved_phone: phone,
          resolved_lid: lid,
        },
      };

      const msgTable = client.from('messages');
      if (externalMessageId && typeof msgTable.upsert === 'function') {
        await msgTable.upsert(msgRow, {
          onConflict: 'conversation_id,message_id',
        });
      } else {
        await msgTable.insert(msgRow);
      }

      // Trigger cadence stop-on-reply (best-effort)
      await handleIncomingLeadReply({
        accountId: channel.account_id,
        phone,
        replyContent: text || undefined,
      }).catch(() => null);
    }
  }

  return NextResponse.json({ accepted: true });
}
