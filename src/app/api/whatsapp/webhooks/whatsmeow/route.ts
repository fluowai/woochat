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
 * POST /api/whatsapp/webhooks/whatsmeow
 * Receives webhook events dispatched by the Whatsmeow (Whatsmeow) engine.
 */
export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.json().catch(() => null);
    const host = req.headers.get('host') ?? '';
    if (!rawBody) {
      return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
    }

    // Process asynchronously via after() to guarantee prompt 200 HTTP response to Whatsmeow
    after(async () => {
      try {
        await processWhatsmeowWebhook(rawBody, host);
      } catch (err) {
        console.error('[whatsmeow webhook] Processing failed:', err);
      }
    });

    return NextResponse.json({ status: 'received' }, { status: 200 });
  } catch (err) {
    console.error('[whatsmeow webhook] Handler error:', err);
    return NextResponse.json({ error: 'Internal Error' }, { status: 500 });
  }
}

async function processWhatsmeowWebhook(payload: any, host: string) {
  const db = await getRequestAdminClient(host);

  const event = payload.event || payload.type || 'messages.upsert';
  if (event === 'connection.update') {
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

  // Resolve account
  let accountId = payload.accountId;
  let configOwnerUserId = '';

  if (!accountId) {
    const { data: channel } = await db
      .from('whatsapp_channels')
      .select('account_id, user_id')
      .in('provider', ['whatsmeow', 'woohub', 'wa-akg'])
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
    console.warn('[whatsmeow webhook] No account resolved for inbound message');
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
      continue;
    }

    const isGroup = remoteJid.includes('@g.us');
    const messageId = key.id || m.id || `wm_${Date.now()}`;
    const fromMe = Boolean(key.fromMe ?? m.fromMe);

    // Extract text content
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

    let mediaUrl: string | null = m.mediaUrl || m.fileUrl || null;
    let mediaType: string = (m.mediaType || m.type || 'text').toLowerCase();

    if (mediaUrl) {
      // Ensure media is saved in MinIO
      try {
        mediaUrl = await syncMediaToMinio(mediaUrl);
      } catch (err) {
        console.warn('[whatsmeow webhook] MinIO media sync notice:', err);
      }
    }

    let phone: string;
    let contactName: string;

    if (isGroup) {
      phone = remoteJid;
      contactName =
        m.groupSubject || m.subject || key.groupName || 'Grupo WhatsApp';
    } else {
      const rawPhone = remoteJid.split('@')[0];
      phone = normalizePhone(rawPhone);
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

    const sessionKey = payload.sessionId || 'default';
    let avatarUrl: string | null = m.avatarUrl || null;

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
        if (!avatarUrl) {
          avatarUrl = await fetchWhatsAppProfilePic(remoteJid, sessionKey);
        }
        if (avatarUrl) {
          updates.avatar_url = avatarUrl;
        }
      }

      if (Object.keys(updates).length > 0) {
        await db.from('contacts').update(updates).eq('id', contactId);
      }
    } else {
      if (!avatarUrl) {
        try {
          avatarUrl = await fetchWhatsAppProfilePic(remoteJid, sessionKey);
        } catch {}
      }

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
          '[whatsmeow webhook] Failed to create contact:',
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
          channel: 'whatsapp',
        })
        .select('id')
        .single();

      if (convError) {
        console.error(
          '[whatsmeow webhook] Failed to create conversation:',
          convError
        );
        continue;
      }
      conversationId = newConv.id;
    }

    // 3. Audio transcription
    let transcription: string | null = null;
    if (mediaType === 'audio' && mediaUrl) {
      try {
        transcription = await transcribeAudio(mediaUrl);
      } catch (err) {
        console.warn('[whatsmeow webhook] Audio transcription notice:', err);
      }
    }

    // 4. Insert message with resolved content_type and metadata support
    const resolvedContentType =
      mediaType && mediaType !== 'text' ? mediaType : 'text';
    const resolvedMediaType = mediaType === 'text' ? null : mediaType;

    const { data: insertedMsg, error: msgError } = await db
      .from('messages')
      .upsert(
        {
          conversation_id: conversationId,
          message_id: messageId,
          sender_type: fromMe ? 'agent' : 'customer',
          content_type: resolvedContentType,
          content_text: contentText,
          media_url: mediaUrl,
          media_type: resolvedMediaType,
          status: fromMe ? 'sent' : 'delivered',
          metadata: {
            transcription: transcription || undefined,
            whatsmeow: true,
            pushName: m.pushName,
          },
        },
        { onConflict: 'conversation_id,message_id' }
      )
      .select('id')
      .maybeSingle();

    if (msgError) {
      console.warn(
        '[whatsmeow webhook] Insert message notice:',
        msgError.message
      );
    }

    // 5. Update conversation timestamp
    await db
      .from('conversations')
      .update({
        last_message_text: contentText || (mediaType ? `[${mediaType}]` : ''),
        last_message_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', conversationId);

    // 5.9 Stop active outbound cadences on reply
    if (!fromMe && !isGroup && accountId && phone) {
      await handleIncomingLeadReply({
        accountId,
        phone,
        replyContent: contentText,
      }).catch((err) =>
        console.warn('[whatsmeow webhook] Stop-on-reply notice:', err)
      );
    }

    // 6. Trigger AI auto-reply if inbound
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
        console.warn('[whatsmeow webhook] AI dispatch notice:', aiErr);
      }
    }
  }
}
