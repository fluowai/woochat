import { NextRequest, NextResponse, after } from 'next/server';
import { normalizePhone } from '@/lib/whatsapp/phone-utils';
import { dispatchInboundToAiReply } from '@/lib/ai/auto-reply';
import { reopenClosedConversation } from '@/lib/conversations/reopen';
import { transcribeAudio } from '@/lib/voice/voicebox-client';
import { syncMediaToMinio } from '@/lib/storage/minio-media-sync';
import { fetchWhatsAppProfilePic } from '@/lib/whatsapp/avatar';
import { handleIncomingLeadReply } from '@/lib/cadences/stop-on-reply';
import { getRequestAdminClient } from '@/lib/tenancy/request-admin';

export const maxDuration = 60;

/**
 * POST /api/whatsapp/webhooks/wa-akg
 * Receives Baileys webhook events dispatched by the headless WA-AKG instance.
 */
export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.json().catch(() => null);
    const host = req.headers.get('host') ?? '';
    if (!rawBody) {
      return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
    }

    // Process asynchronously via after() to guarantee prompt 200 HTTP response to WA-AKG
    after(async () => {
      try {
        await processAkgWebhook(rawBody, host);
      } catch (err) {
        console.error('[wa-akg webhook] Processing failed:', err);
      }
    });

    return NextResponse.json({ status: 'received' }, { status: 200 });
  } catch (err) {
    console.error('[wa-akg webhook] Handler error:', err);
    return NextResponse.json({ error: 'Internal Error' }, { status: 500 });
  }
}

async function processAkgWebhook(payload: any, host: string) {
  const db = await getRequestAdminClient(host);

  // Extract message data regardless of Baileys event envelope variations
  const event = payload.event || payload.type || 'messages.upsert';
  if (event === 'connection.update') {
    console.log('[wa-akg webhook] Connection state update:', payload.data);
    return;
  }

  const msgList = Array.isArray(payload.data?.messages)
    ? payload.data.messages
    : Array.isArray(payload.messages)
      ? payload.messages
      : payload.message || payload.data
        ? [payload.data || payload.message]
        : [];

  if (msgList.length === 0) return;

  // Resolve account: first check connected whatsapp_channels / config
  let accountId = payload.accountId;
  let configOwnerUserId = '';

  if (!accountId) {
    const { data: channel } = await db
      .from('whatsapp_channels')
      .select('account_id, user_id')
      .in('provider', ['woohub', 'wa-akg'])
      .eq('connection_state', 'connected')
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (channel?.account_id) {
      accountId = channel.account_id;
      configOwnerUserId = channel.user_id || '';
    }
  }

  if (!accountId) {
    const { data: waConfig } = await db
      .from('whatsapp_config')
      .select('account_id, user_id')
      .eq('status', 'connected')
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (waConfig?.account_id) {
      accountId = waConfig.account_id;
      configOwnerUserId = waConfig.user_id || '';
    }
  }

  if (!accountId) {
    const { data: defaultAccount } = await db
      .from('accounts')
      .select('id')
      .limit(1)
      .single();
    accountId = defaultAccount?.id;
  }

  if (!configOwnerUserId && accountId) {
    const { data: prof } = await db
      .from('profiles')
      .select('user_id')
      .eq('account_id', accountId)
      .limit(1)
      .maybeSingle();
    configOwnerUserId = prof?.user_id || '';

    if (!configOwnerUserId) {
      const { data: member } = await db
        .from('account_members')
        .select('user_id')
        .eq('account_id', accountId)
        .order('role', { ascending: true })
        .limit(1)
        .maybeSingle();
      configOwnerUserId = member?.user_id || '';
    }
  }

  if (!accountId) {
    console.warn('[wa-akg webhook] No account resolved for inbound message');
    return;
  }

  for (const m of msgList) {
    const key = m.key || {};
    const remoteJid = key.remoteJid || m.from || m.remoteJid || '';
    if (
      !remoteJid ||
      remoteJid.includes('@newsletter') ||
      remoteJid.includes('@broadcast')
    ) {
      // Ignore newsletter and broadcast status messages
      continue;
    }

    const isGroup = remoteJid.includes('@g.us');
    const messageId = key.id || m.id || `akg_${Date.now()}`;
    const fromMe = Boolean(key.fromMe ?? m.fromMe);

    // Extract text or media (supporting both normalized WA-AKG and raw Baileys proto)
    const msg = m.message || m;
    let contentText =
      m.content ||
      msg.content ||
      msg.conversation ||
      msg.extendedTextMessage?.text ||
      msg.text ||
      msg.imageMessage?.caption ||
      msg.videoMessage?.caption ||
      msg.documentMessage?.caption ||
      '';

    let mediaUrl: string | null = null;
    let mediaType: string = 'text';

    const normalizedType = (m.type || '').toUpperCase();
    if (normalizedType === 'IMAGE' || msg.imageMessage) {
      mediaType = 'image';
      mediaUrl = m.fileUrl || msg.imageMessage?.url || null;
    } else if (normalizedType === 'AUDIO' || msg.audioMessage) {
      mediaType = 'audio';
      mediaUrl = m.fileUrl || msg.audioMessage?.url || null;
    } else if (normalizedType === 'VIDEO' || msg.videoMessage) {
      mediaType = 'video';
      mediaUrl = m.fileUrl || msg.videoMessage?.url || null;
    } else if (normalizedType === 'DOCUMENT' || msg.documentMessage) {
      mediaType = 'document';
      mediaUrl = m.fileUrl || msg.documentMessage?.url || null;
    } else if (normalizedType === 'STICKER' || msg.stickerMessage) {
      mediaType = 'sticker';
      mediaUrl = m.fileUrl || msg.stickerMessage?.url || null;
    }

    if (mediaUrl) {
      // If relative URL from WA-AKG (e.g. /api/media/...), qualify with WA_AKG_BASE_URL
      if (mediaUrl.startsWith('/')) {
        const akgBase = (
          process.env.WA_AKG_BASE_URL || 'http://localhost:3001'
        ).replace(/\/+$/, '');
        mediaUrl = `${akgBase}${mediaUrl}`;
      }
      try {
        mediaUrl = await syncMediaToMinio(mediaUrl);
      } catch (err) {
        console.warn('[wa-akg webhook] Failed to sync media to MinIO:', err);
      }
    }

    let phone: string;
    let contactName: string;

    if (isGroup) {
      phone = remoteJid;
      let groupSubject = m.groupSubject || m.subject || key.groupName;
      if (!groupSubject) {
        try {
          const { Client } = require('pg');
          const dbUrl = (process.env.DATABASE_URL || '').replace(
            ':6543/',
            ':5432/'
          );
          const pgClient = new Client({
            connectionString: dbUrl,
            ssl: { rejectUnauthorized: false },
          });
          await pgClient.connect();
          const gRes = await pgClient.query(
            'SELECT subject FROM woohub."Group" WHERE jid = $1 LIMIT 1',
            [remoteJid]
          );
          await pgClient.end().catch(() => {});
          if (gRes.rows[0]?.subject) {
            groupSubject = gRes.rows[0].subject;
          }
        } catch {}
      }
      contactName = groupSubject || 'Grupo WhatsApp';
    } else {
      const rawPhone = remoteJid.split('@')[0];
      phone = normalizePhone(rawPhone);
      // For inbound messages (!fromMe), m.pushName is the sender's real WhatsApp display name.
      // For outbound messages (fromMe), m.pushName is the instance owner, NOT the contact!
      if (!fromMe) {
        contactName =
          m.pushName || m.sender?.name || m.verifiedBizName || phone;
      } else {
        contactName = phone;
      }
    }

    const participant = key.participant || m.participant || m.senderJid || '';
    const authorName =
      m.pushName || (participant ? participant.split('@')[0] : '');

    if (
      isGroup &&
      !fromMe &&
      authorName &&
      contentText &&
      !contentText.startsWith(`[${authorName}]`)
    ) {
      contentText = `[${authorName}]: ${contentText}`;
    }

    // Check idempotent replay
    const { data: existingMsg } = await db
      .from('messages')
      .select('id')
      .eq('message_id', messageId)
      .maybeSingle();

    if (existingMsg) {
      continue;
    }

    // 1. Find or create contact
    let contactId: string | null = null;
    const digitsOnly = phone.replace(/\D/g, '');
    const phoneCandidates = [phone, `+${digitsOnly}`, digitsOnly];
    if (digitsOnly.startsWith('55')) {
      const ddd = digitsOnly.slice(2, 4);
      if (digitsOnly.length === 13 && digitsOnly[4] === '9') {
        const without9 = `55${ddd}${digitsOnly.slice(5)}`;
        phoneCandidates.push(without9, `+${without9}`);
      } else if (digitsOnly.length === 12) {
        const with9 = `55${ddd}9${digitsOnly.slice(4)}`;
        phoneCandidates.push(with9, `+${with9}`);
      }
    }

    const { data: existingContact } = await db
      .from('contacts')
      .select('id, name, avatar_url, phone')
      .eq('account_id', accountId)
      .in('phone', phoneCandidates)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    const sessionKey =
      payload.sessionId ||
      payload.session ||
      payload.data?.sessionId ||
      'default';

    if (existingContact) {
      contactId = existingContact.id;
      const updates: Record<string, unknown> = {};

      if (isGroup && contactName && existingContact.name !== contactName) {
        updates.name = contactName;
        updates.company = 'Grupo WhatsApp';
      } else if (!fromMe && m.pushName) {
        const curName = existingContact.name || '';
        const isPlaceholder =
          !curName ||
          curName.startsWith('Contato ') ||
          curName === 'Paulo' ||
          /^\+?\d+$/.test(curName);

        if (
          isPlaceholder ||
          (m.pushName && curName !== m.pushName && !isGroup)
        ) {
          updates.name = m.pushName;
        }
      }

      // Check and fetch avatar if missing
      if (!existingContact.avatar_url) {
        const pic = await fetchWhatsAppProfilePic(remoteJid, sessionKey);
        if (pic) {
          updates.avatar_url = pic;
        }
      }

      if (Object.keys(updates).length > 0) {
        await db.from('contacts').update(updates).eq('id', contactId);
      }
    } else {
      let avatarUrl: string | null = null;
      try {
        avatarUrl = await fetchWhatsAppProfilePic(remoteJid, sessionKey);
      } catch {}

      const { data: newContact, error: contactError } = await db
        .from('contacts')
        .insert({
          account_id: accountId,
          user_id: configOwnerUserId || null,
          phone,
          name: contactName,
          avatar_url: avatarUrl,
          company: isGroup ? 'Grupo WhatsApp' : null,
        })
        .select('id')
        .single();

      if (contactError) {
        console.error(
          '[wa-akg webhook] Failed to create contact:',
          contactError
        );
        continue;
      }
      contactId = newContact.id;
    }

    // 2. Find or create conversation
    let conversationId: string | null = null;
    const { data: existingConv } = await db
      .from('conversations')
      .select('id, status')
      .eq('account_id', accountId)
      .eq('contact_id', contactId)
      .maybeSingle();

    if (existingConv) {
      conversationId = existingConv.id;
      if (existingConv.status === 'closed' && !fromMe) {
        await reopenClosedConversation(db, existingConv);
      }
    } else {
      const { data: newConv, error: convError } = await db
        .from('conversations')
        .insert({
          account_id: accountId,
          user_id: configOwnerUserId || null,
          contact_id: contactId,
          status: 'open',
          unread_count: fromMe ? 0 : 1,
          last_message_at: new Date().toISOString(),
          ai_autoreply_disabled: isGroup ? true : false,
        })
        .select('id')
        .single();

      if (convError) {
        console.error(
          '[wa-akg webhook] Failed to create conversation:',
          convError
        );
        continue;
      }
      conversationId = newConv.id;
    }

    // 3. Insert message
    const { data: insertedMsg, error: msgError } = await db
      .from('messages')
      .upsert(
        {
          conversation_id: conversationId,
          message_id: messageId,
          sender_type: fromMe ? 'agent' : 'customer',
          content_type: mediaType,
          content_text:
            contentText || (mediaType !== 'text' ? `[${mediaType}]` : ''),
          media_url: mediaUrl,
          status: 'delivered',
          created_at: new Date().toISOString(),
          ai_generated: false,
        },
        { onConflict: 'conversation_id,message_id' }
      )
      .select('id')
      .maybeSingle();

    if (msgError) {
      console.error('[wa-akg webhook] Failed to insert message:', msgError);
      continue;
    }

    // Audio Transcription (Voicebox / Whisper STT integration)
    if (!fromMe && mediaType === 'audio' && mediaUrl && insertedMsg?.id) {
      try {
        const text = await transcribeAudio(mediaUrl);
        if (text && !text.startsWith('[Áudio]: Mensagem de voz recebida.')) {
          contentText = `[Áudio]: ${text}`;
          await db
            .from('messages')
            .update({ content_text: contentText })
            .eq('id', insertedMsg.id);
        }
      } catch (sttErr) {
        console.warn(
          '[wa-akg webhook] STT transcription ignored error:',
          sttErr
        );
      }
    }

    // 4. Update conversation's last message time & unread count
    const previewText =
      contentText || (mediaType !== 'text' ? `[${mediaType}]` : '');
    if (!fromMe) {
      const { error: bumpErr } = await db.rpc('bump_conversation_on_inbound', {
        p_conversation_id: conversationId,
        p_last_message_text: previewText,
      });

      if (bumpErr) {
        console.warn(
          '[wa-akg webhook] bump_conversation_on_inbound error, updating directly:',
          bumpErr
        );
        await db
          .from('conversations')
          .update({
            last_message_at: new Date().toISOString(),
            last_message_text: previewText,
            waiting_since: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          })
          .eq('id', conversationId);
      }
    } else {
      // Outbound message from user/sync: update last message without incrementing unread
      await db
        .from('conversations')
        .update({
          last_message_at: new Date().toISOString(),
          last_message_text: previewText,
          updated_at: new Date().toISOString(),
        })
        .eq('id', conversationId);
    }

    // 4.1 Dispatch Realtime WebSocket Broadcast immediately to open inboxes
    try {
      const realtimeChannel = db.channel('inbox-realtime');
      await realtimeChannel.send({
        type: 'broadcast',
        event: 'inbox_update',
        payload: {
          type: 'message',
          conversation_id: conversationId,
          message: {
            id: insertedMsg?.id || `msg_${messageId}`,
            conversation_id: conversationId,
            message_id: messageId,
            sender_type: fromMe ? 'agent' : 'customer',
            content_type: mediaType,
            content_text:
              contentText || (mediaType !== 'text' ? `[${mediaType}]` : ''),
            media_url: mediaUrl,
            status: 'delivered',
            created_at: new Date().toISOString(),
            ai_generated: false,
          },
          account_id: accountId,
        },
      });
    } catch (bcErr) {
      // best-effort
    }

    // 4.9 Stop any active outbound cadences on reply
    if (!fromMe && !isGroup && accountId && phone) {
      await handleIncomingLeadReply({
        accountId,
        phone,
        replyContent: contentText,
      }).catch((err) =>
        console.warn('[wa-akg webhook] Stop-on-reply error:', err)
      );
    }

    // 5. Trigger Hermes AI Auto-Reply if inbound (only when text or transcribed audio present)
    if (
      !fromMe &&
      conversationId &&
      contactId &&
      configOwnerUserId &&
      contentText.trim()
    ) {
      try {
        await dispatchInboundToAiReply({
          accountId,
          conversationId,
          contactId,
          configOwnerUserId,
          inboundMessageId: messageId,
        });
      } catch (aiErr) {
        console.warn('[wa-akg webhook] AI auto-reply dispatch error:', aiErr);
      }
    }
  }
}
