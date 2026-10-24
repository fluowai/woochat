import { NextRequest, NextResponse, after } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { normalizePhone } from '@/lib/whatsapp/phone-utils';
import { dispatchInboundToAiReply } from '@/lib/ai/auto-reply';
import { reopenClosedConversation } from '@/lib/conversations/reopen';
import { transcribeAudio } from '@/lib/voice/voicebox-client';
import { syncMediaToMinio } from '@/lib/storage/minio-media-sync';

// Lazy-initialized admin client
let _adminClient: any = null;
function supabaseAdmin() {
  if (!_adminClient) {
    _adminClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );
  }
  return _adminClient;
}

export const maxDuration = 60;

/**
 * POST /api/whatsapp/webhooks/wa-akg
 * Receives Baileys webhook events dispatched by the headless WA-AKG instance.
 */
export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.json().catch(() => null);
    if (!rawBody) {
      return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
    }

    // Process asynchronously via after() to guarantee prompt 200 HTTP response to WA-AKG
    after(async () => {
      try {
        await processAkgWebhook(rawBody);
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

async function processAkgWebhook(payload: any) {
  const db = supabaseAdmin();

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
    configOwnerUserId = prof?.user_id || '629b94f7-5e2b-470f-b995-ad5f293af073';
  }

  if (!accountId) {
    console.warn('[wa-akg webhook] No account resolved for inbound message');
    return;
  }

  for (const m of msgList) {
    const key = m.key || {};
    const remoteJid = key.remoteJid || m.from || '';
    if (!remoteJid || remoteJid.includes('@g.us')) {
      // Ignore group messages for now if CRM is strictly 1:1 commercial
      continue;
    }

    const messageId = key.id || m.id || `akg_${Date.now()}`;
    const fromMe = Boolean(key.fromMe || m.fromMe);

    // Extract text or media
    const msg = m.message || m;
    let contentText =
      msg.conversation ||
      msg.extendedTextMessage?.text ||
      msg.text ||
      msg.imageMessage?.caption ||
      msg.videoMessage?.caption ||
      msg.documentMessage?.caption ||
      '';

    let mediaUrl: string | null = null;
    let mediaType: string = 'text';

    if (msg.imageMessage) {
      mediaType = 'image';
      mediaUrl = msg.imageMessage.url || null;
    } else if (msg.audioMessage) {
      mediaType = 'audio';
      mediaUrl = msg.audioMessage.url || null;
    } else if (msg.videoMessage) {
      mediaType = 'video';
      mediaUrl = msg.videoMessage.url || null;
    } else if (msg.documentMessage) {
      mediaType = 'document';
      mediaUrl = msg.documentMessage.url || null;
    } else if (msg.stickerMessage) {
      mediaType = 'sticker';
      mediaUrl = msg.stickerMessage.url || null;
    }

    if (mediaUrl) {
      try {
        mediaUrl = await syncMediaToMinio(mediaUrl);
      } catch (err) {
        console.warn('[wa-akg webhook] Failed to sync media to MinIO:', err);
      }
    }

    const rawPhone = remoteJid.split('@')[0];
    const phone = normalizePhone(rawPhone);
    const pushName = m.pushName || m.verifiedBizName || phone;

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
    const { data: existingContact } = await db
      .from('contacts')
      .select('id, name')
      .eq('account_id', accountId)
      .eq('phone', phone)
      .maybeSingle();

    if (existingContact) {
      contactId = existingContact.id;
      if (!existingContact.name && pushName) {
        await db
          .from('contacts')
          .update({ name: pushName })
          .eq('id', contactId);
      }
    } else {
      const { data: newContact, error: contactError } = await db
        .from('contacts')
        .insert({
          account_id: accountId,
          user_id: configOwnerUserId || '629b94f7-5e2b-470f-b995-ad5f293af073',
          phone,
          name: pushName || phone,
        })
        .select('id')
        .single();

      if (contactError) {
        console.error('[wa-akg webhook] Failed to create contact:', contactError);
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
          user_id: configOwnerUserId || '629b94f7-5e2b-470f-b995-ad5f293af073',
          contact_id: contactId,
          status: 'open',
          unread_count: fromMe ? 0 : 1,
          last_message_at: new Date().toISOString(),
        })
        .select('id')
        .single();

      if (convError) {
        console.error('[wa-akg webhook] Failed to create conversation:', convError);
        continue;
      }
      conversationId = newConv.id;
    }

    // 3. Insert message
    const { data: insertedMsg, error: msgError } = await db
      .from('messages')
      .insert({
        conversation_id: conversationId,
        message_id: messageId,
        sender_type: fromMe ? 'agent' : 'customer',
        content_type: mediaType,
        content_text: contentText || (mediaType !== 'text' ? `[${mediaType}]` : ''),
        media_url: mediaUrl,
        status: 'delivered',
        created_at: new Date().toISOString(),
        ai_generated: false,
      })
      .select('id')
      .single();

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
        console.warn('[wa-akg webhook] STT transcription ignored error:', sttErr);
      }
    }

    // 4. Update conversation's last message time & unread count
    if (!fromMe) {
      await db.rpc('increment_conversation_unread', { conv_id: conversationId }).catch(async () => {
        // Fallback manual update
        await db
          .from('conversations')
          .update({
            last_message_at: new Date().toISOString(),
            last_message_preview: contentText.slice(0, 100),
          })
          .eq('id', conversationId);
      });

      // 5. Trigger Hermes AI Auto-Reply if inbound (only when text or transcribed audio present)
      if (conversationId && contactId && configOwnerUserId && contentText.trim()) {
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
}
