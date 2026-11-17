import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { findExistingContact, isUniqueViolation } from '@/lib/contacts/dedupe';
import { resolveAuditUserId } from '@/lib/api/v1/contacts';
import { handleIncomingLeadReply } from '@/lib/cadences/stop-on-reply';
import { toConnectionState } from '@/app/api/whatsapp/instances/route';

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

export async function POST(request: NextRequest) {
  if (!authorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const payload = (await request.json().catch(() => null)) as any;
  if (!payload || typeof payload !== 'object') {
    return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
  }

  // WAHA sends `{ event: "session.status" | "message", session: "...", payload: { ... } }`.
  // Also tolerate flat or `{ event: { ... } }` synthetic shapes.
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
    .select('id,account_id,user_id,name,connection_state')
    .eq('provider', 'waha')
    .eq('phone_number_id', session)
    .maybeSingle();

  if (!channel) {
    return NextResponse.json({ accepted: true, ignored: 'unknown_session' });
  }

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
    message.body || message.text?.body || message.caption || null;
  const mediaObj =
    message.media && typeof message.media === 'object' ? message.media : null;
  const mediaUrl: string | null =
    mediaObj?.url || message.mediaUrl || message.media_url || null;
  const hasMedia = Boolean(message.hasMedia || mediaUrl);

  if (
    rawChatId &&
    String(rawChatId) !== 'status@broadcast' &&
    !fromMe &&
    (text || hasMedia)
  ) {
    // Receiving an inbound message proves this WAHA instance is connected
    if (channel.connection_state !== 'connected') {
      await client
        .from('whatsapp_channels')
        .update({
          connection_state: 'connected',
          last_error: null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', channel.id);
    }

    const rawFrom = String(rawChatId);
    const isGroup = rawFrom.endsWith('@g.us');
    const phone = isGroup
      ? rawFrom
      : rawFrom.split('@')[0].replace(/\D/g, '');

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

    const notifyName: string =
      message.notifyName ||
      message._data?.notifyName ||
      payload.me?.pushName ||
      phone;

    // Resolve or create Contact (respecting user_id NOT NULL and phone dedupe)
    let contactId: string | null = null;
    const existingContact = isGroup
      ? await client
          .from('contacts')
          .select('id,name')
          .eq('account_id', channel.account_id)
          .eq('phone', phone)
          .limit(1)
          .maybeSingle()
          .then((r) => r.data)
      : await findExistingContact(client, channel.account_id, phone).catch(
          () => null
        );

    if (existingContact?.id) {
      contactId = existingContact.id;
    } else {
      const { data: createdContact, error: contactErr } = await client
        .from('contacts')
        .insert({
          account_id: channel.account_id,
          user_id: ownerUserId,
          phone,
          name: notifyName,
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
      const msgRow = {
        conversation_id: conversationId,
        sender_type: 'customer' as const,
        content_type: contentType,
        content_text: text,
        media_url: mediaUrl,
        media_type: mediaObj?.mimetype || null,
        message_id: externalMessageId,
        status: 'delivered' as const,
        metadata: {
          ...payload,
          waha_session: session,
          channel_id: channel.id,
          channel_name: channel.name,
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
