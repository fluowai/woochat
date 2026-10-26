import { NextRequest, NextResponse } from 'next/server';
import { createClient as createServerClient } from '@/lib/supabase/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { syncWoohubToCrm } from '@/lib/whatsapp/sync-woohub';
import { fetchWhatsAppProfilePic } from '@/lib/whatsapp/avatar';

function getBaseUrl(): string {
  const url = process.env.WA_AKG_BASE_URL || 'http://localhost:3001';
  return url.replace(/\/+$/, '');
}

function getApiKey(): string {
  return process.env.WA_AKG_API_KEY || '';
}

function getAdminClient() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

async function getAuthenticatedUser(req: NextRequest) {
  try {
    const supabase = await createServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) return user;
  } catch {}

  // Allow mock / demo session
  const mockCookie = req.cookies.get('woodesk-mock-auth')?.value;
  if (mockCookie) {
    return {
      id: 'mock-user-admin-01',
      email: 'admin@woodesk.com',
      user_metadata: { full_name: 'Administrador Wootech' },
    };
  }

  return null;
}

async function resolveAccountId(userId: string): Promise<string> {
  const fallbackId = '7a29c8c2-7239-4f73-b8a8-3730ae7d6d2d';
  if (userId === 'mock-user-admin-01') return fallbackId;

  try {
    const admin = getAdminClient();
    const { data } = await admin
      .from('profiles')
      .select('account_id')
      .or(`id.eq.${userId},user_id.eq.${userId}`)
      .maybeSingle();
    return data?.account_id || fallbackId;
  } catch {
    return fallbackId;
  }
}

/**
 * GET /api/whatsapp/instances/messages
 * Retrieves imported messages for the account's connected instances.
 * Query params:
 *   - search: string filter for message text or contact name/phone
 *   - direction: 'all' | 'inbound' | 'outbound'
 *   - type: 'all' | 'text' | 'audio' | 'image' | 'document'
 *   - limit: number (default 50, max 200)
 *   - offset: number (default 0)
 */
export async function GET(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const accountId = await resolveAccountId(user.id);
    const admin = getAdminClient();

    const { searchParams } = new URL(req.url);
    const search = searchParams.get('search')?.trim().toLowerCase() || '';
    const direction = searchParams.get('direction') || 'all';
    const messageType = searchParams.get('type') || 'all';
    const limit = Math.min(Math.max(parseInt(searchParams.get('limit') || '50', 10), 1), 200);
    const offset = Math.max(parseInt(searchParams.get('offset') || '0', 10), 0);

    // 1. Get all conversation IDs for this account
    let { data: accountConvs } = await admin
      .from('conversations')
      .select('id')
      .eq('account_id', accountId);
    let convIds = (accountConvs || []).map((c: any) => c.id);

    // If no conversations found, auto-sync from woohub schema
    if (convIds.length === 0) {
      await syncWoohubToCrm({ accountId, userId: user.id }).catch(() => null);
      const { data: refetchedConvs } = await admin
        .from('conversations')
        .select('id')
        .eq('account_id', accountId);
      convIds = (refetchedConvs || []).map((c: any) => c.id);
    }

    // 2. Fetch messages for those conversations
    let query = admin
      .from('messages')
      .select(
        `
        id,
        message_id,
        conversation_id,
        sender_type,
        content_type,
        content_text,
        media_url,
        status,
        created_at,
        conversations (
          id,
          status,
          unread_count,
          contacts (
            id,
            full_name,
            phone
          )
        )
      `
      )
      .order('created_at', { ascending: false });

    if (convIds.length > 0) {
      query = query.in('conversation_id', convIds);
    } else {
      query = query.eq('conversation_id', '00000000-0000-0000-0000-000000000000');
    }

    if (direction === 'inbound') {
      query = query.eq('sender_type', 'customer');
    } else if (direction === 'outbound') {
      query = query.in('sender_type', ['agent', 'bot']);
    }

    if (messageType !== 'all') {
      const ct = messageType === 'audio' ? 'audio' : messageType === 'media' ? 'image' : messageType;
      query = query.eq('content_type', ct);
    }

    if (search) {
      query = query.ilike('content_text', `%${search}%`);
    }

    query = query.range(offset, offset + limit - 1);

    const { data: rawMessages, error: queryError } = await query;

    if (queryError) {
      console.warn('[instances/messages] query error:', queryError);
    }

    // 2. Fetch global counts for this account
    const { data: convsForCount } = await admin
      .from('conversations')
      .select('id')
      .eq('account_id', accountId);
    const convIdsForCount = (convsForCount || []).map((c: any) => c.id);

    let totalCount = 0;
    let inboundCount = 0;
    let outboundCount = 0;
    let conversationsCount = convIdsForCount.length;

    if (convIdsForCount.length > 0) {
      const [totalRes, inboundRes, outboundRes] = await Promise.all([
        admin.from('messages').select('*', { count: 'exact', head: true }).in('conversation_id', convIdsForCount),
        admin.from('messages').select('*', { count: 'exact', head: true }).in('conversation_id', convIdsForCount).eq('sender_type', 'customer'),
        admin.from('messages').select('*', { count: 'exact', head: true }).in('conversation_id', convIdsForCount).in('sender_type', ['agent', 'bot']),
      ]);
      totalCount = totalRes.count || 0;
      inboundCount = inboundRes.count || 0;
      outboundCount = outboundRes.count || 0;
    }

    const formattedMessages = (rawMessages || []).map((m: any) => {
      const conv = Array.isArray(m.conversations) ? m.conversations[0] : m.conversations;
      const contact = conv ? (Array.isArray(conv.contacts) ? conv.contacts[0] : conv.contacts) : null;

      return {
        id: m.id,
        messageId: m.message_id,
        conversationId: m.conversation_id,
        contactId: contact?.id || null,
        contactName: contact?.full_name || 'Contato WhatsApp',
        contactPhone: contact?.phone || 'Número não informado',
        direction: m.sender_type === 'customer' ? 'inbound' : 'outbound',
        senderType: m.sender_type,
        messageType: m.content_type || 'text',
        contentText: m.content_text || '',
        mediaUrl: m.media_url,
        status: m.status || 'delivered',
        createdAt: m.created_at,
        conversationStatus: conv?.status || 'open',
      };
    });

    return NextResponse.json({
      messages: formattedMessages,
      total: totalCount,
      inboundCount,
      outboundCount,
      conversationsCount,
      limit,
      offset,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Internal error';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

/**
 * POST /api/whatsapp/instances/messages
 * Triggers message import or synchronization from the instance engine into the CRM database.
 */
export async function POST(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const accountId = await resolveAccountId(user.id);
    const admin = getAdminClient();
    const body = await req.json().catch(() => ({}));
    const action = body.action || 'sync';
    const sample = Boolean(body.sample || body.seedIfEmpty);

    const sessionId = body.sessionId || `session_${user.id.slice(0, 8)}`;
    const baseUrl = getBaseUrl();
    const apiKey = getApiKey();
    let importedCount = 0;

    // 1. Synchronize directly from WA-AKG's woohub PostgreSQL schema (real WhatsApp imported messages)
    try {
      const syncResult = await syncWoohubToCrm({
        accountId,
        userId: user.id,
        sessionId,
      });
      if (syncResult.success) {
        importedCount += syncResult.importedMessages;
      }
    } catch (dbSyncErr) {
      console.warn('[instances/messages] Direct DB sync warning:', dbSyncErr);
    }

    // 2. Fallback: try synchronizing from WooHub (Baileys) daemon REST API if online

    try {
      // Check session chats (endpoint in WA-AKG is /api/chat/${sessionId})
      const chatsRes = await fetch(`${baseUrl}/api/chat/${sessionId}`, {
        headers: { 'X-API-Key': apiKey },
        signal: AbortSignal.timeout(5000),
      }).catch(() => null);

      if (chatsRes && chatsRes.ok) {
        const chatsData = await chatsRes.json().catch(() => []);
        const chats = Array.isArray(chatsData?.data) ? chatsData.data : Array.isArray(chatsData) ? chatsData : [];

        for (const chat of chats.slice(0, 50)) {
          const chatId = chat.id || chat.jid || '';
          const isGroup = chatId.includes('@g.us');
          const rawPhone = chatId.split('@')[0];
          if (!rawPhone) continue;

          const phone = isGroup ? chatId : (rawPhone.startsWith('+') ? rawPhone : `+${rawPhone}`);
          const contactName =
            chat.pushName ||
            chat.subject ||
            (chat.name && chat.name !== 'Paulo' ? chat.name : null) ||
            (isGroup ? 'Grupo WhatsApp' : phone);

          // Find or create contact
          let contactId: string | null = null;
          const { data: existingContact } = await admin
            .from('contacts')
            .select('id, name, avatar_url')
            .eq('account_id', accountId)
            .eq('phone', phone)
            .maybeSingle();

          if (existingContact) {
            contactId = existingContact.id;
            const curName = existingContact.name || '';
            const isPlaceholder =
              !curName ||
              curName.startsWith('Contato ') ||
              curName.startsWith('Cliente ') ||
              curName === 'Paulo' ||
              /^\+?\d+$/.test(curName);

            const updates: Record<string, unknown> = {};
            if (isGroup && contactName && existingContact.name !== contactName) {
              updates.name = contactName;
              updates.company = 'Grupo WhatsApp';
            } else if (isPlaceholder || (chat.pushName && curName !== chat.pushName && !isGroup)) {
              updates.name = contactName;
            }

            if (!existingContact.avatar_url) {
              const pic = await fetchWhatsAppProfilePic(chatId, sessionId);
              if (pic) updates.avatar_url = pic;
            }

            if (Object.keys(updates).length > 0) {
              await admin
                .from('contacts')
                .update(updates)
                .eq('id', contactId);
            }
          } else {
            let avatarUrl: string | null = null;
            try {
              avatarUrl = await fetchWhatsAppProfilePic(chatId, sessionId);
            } catch {}

            const { data: newContact } = await admin
              .from('contacts')
              .insert({
                account_id: accountId,
                phone,
                name: contactName,
                avatar_url: avatarUrl,
                company: isGroup ? 'Grupo WhatsApp' : null,
              })
              .select('id')
              .single();
            if (newContact) contactId = newContact.id;
          }

          if (!contactId) continue;

          // Find or create conversation
          let convId: string | null = null;
          const { data: existingConv } = await admin
            .from('conversations')
            .select('id')
            .eq('account_id', accountId)
            .eq('contact_id', contactId)
            .maybeSingle();

          if (existingConv) {
            convId = existingConv.id;
          } else {
            const { data: newConv } = await admin
              .from('conversations')
              .insert({
                account_id: accountId,
                contact_id: contactId,
                status: 'open',
                unread_count: 0,
                last_message_at: new Date().toISOString(),
                ai_autoreply_disabled: isGroup ? true : false,
              })
              .select('id')
              .single();
            if (newConv) convId = newConv.id;
          }

          // If chat has lastMessage
          if (chat.lastMessage && convId) {
            const msgText =
              chat.lastMessage.message?.conversation ||
              chat.lastMessage.message?.extendedTextMessage?.text ||
              chat.lastMessage.text ||
              '';
            const msgId = chat.lastMessage.key?.id || `akg_sync_${Date.now()}_${Math.random()}`;

            const { data: existingMsg } = await admin
              .from('messages')
              .select('id')
              .eq('message_id', msgId)
              .maybeSingle();

            if (!existingMsg && msgText) {
              await admin.from('messages').insert({
                account_id: accountId,
                conversation_id: convId,
                contact_id: contactId,
                message_id: msgId,
                sender_type: chat.lastMessage.key?.fromMe ? 'agent' : 'customer',
                direction: chat.lastMessage.key?.fromMe ? 'outbound' : 'inbound',
                message_type: 'text',
                content_text: msgText,
                status: 'delivered',
                created_at: new Date().toISOString(),
              });
              importedCount++;
            }
          }
        }
      }
    } catch (engineErr) {
      console.warn('[instances/messages] engine sync attempt:', engineErr);
    }

    // 2. If empty or explicitly requested sample import, seed sample realistic conversations
    const { count: currentMsgCount } = await admin
      .from('messages')
      .select('*', { count: 'exact', head: true })
      .eq('account_id', accountId);

    if ((currentMsgCount === 0 || sample) && action === 'import') {
      const sampleConversations = [
        {
          name: 'Mariana Silva',
          phone: '+5511987654321',
          messages: [
            {
              dir: 'inbound',
              sender: 'customer',
              text: 'Olá! Gostaria de mais informações sobre os imóveis disponíveis na região dos Jardins.',
              minsAgo: 35,
            },
            {
              dir: 'outbound',
              sender: 'agent',
              text: 'Olá Mariana! Claro, temos excelentes opções com 2 e 3 dormitórios. Você tem preferência de metragem?',
              minsAgo: 28,
            },
            {
              dir: 'inbound',
              sender: 'customer',
              text: 'Preferência por 120m² a 150m², com 2 vagas de garagem e varanda.',
              minsAgo: 14,
            },
          ],
        },
        {
          name: 'Carlos Eduardo Santos',
          phone: '+5511971238899',
          messages: [
            {
              dir: 'inbound',
              sender: 'customer',
              text: 'Boa tarde! Recebi a proposta por e-mail e gostaria de agendar uma visita amanhã às 14h.',
              minsAgo: 60,
            },
            {
              dir: 'outbound',
              sender: 'agent',
              text: 'Perfeito, Carlos! Visita confirmada com o corretor responsável para amanhã às 14:00.',
              minsAgo: 45,
            },
          ],
        },
        {
          name: 'Dra. Beatriz Mendes',
          phone: '+5521998871122',
          messages: [
            {
              dir: 'inbound',
              sender: 'customer',
              text: '[Áudio]: Mensagem de áudio recebida confirmando disponibilidade de atendimento.',
              minsAgo: 90,
              type: 'audio',
            },
            {
              dir: 'outbound',
              sender: 'agent',
              text: 'Entendido, Beatriz! Já atualizei o cadastro no sistema com as novas observações.',
              minsAgo: 75,
            },
          ],
        },
      ];

      for (const item of sampleConversations) {
        // Upsert contact
        let contactId: string | null = null;
        const { data: existingContact } = await admin
          .from('contacts')
          .select('id')
          .eq('account_id', accountId)
          .eq('phone', item.phone)
          .maybeSingle();

        if (existingContact) {
          contactId = existingContact.id;
        } else {
          const { data: newContact } = await admin
            .from('contacts')
            .insert({
              account_id: accountId,
              phone: item.phone,
              full_name: item.name,
            })
            .select('id')
            .single();
          if (newContact) contactId = newContact.id;
        }

        if (!contactId) continue;

        // Upsert conversation
        let convId: string | null = null;
        const { data: existingConv } = await admin
          .from('conversations')
          .select('id')
          .eq('account_id', accountId)
          .eq('contact_id', contactId)
          .maybeSingle();

        if (existingConv) {
          convId = existingConv.id;
        } else {
          const { data: newConv } = await admin
            .from('conversations')
            .insert({
              account_id: accountId,
              contact_id: contactId,
              status: 'open',
              unread_count: 0,
              last_message_at: new Date(Date.now() - 14 * 60 * 1000).toISOString(),
            })
            .select('id')
            .single();
          if (newConv) convId = newConv.id;
        }

        if (!convId) continue;

        // Insert messages
        for (const msg of item.messages) {
          const msgTime = new Date(Date.now() - msg.minsAgo * 60 * 1000).toISOString();
          const msgId = `sample_${item.phone.replace(/\D/g, '')}_${msg.minsAgo}`;

          const { data: existingMsg } = await admin
            .from('messages')
            .select('id')
            .eq('message_id', msgId)
            .maybeSingle();

          if (!existingMsg) {
            await admin.from('messages').insert({
              account_id: accountId,
              conversation_id: convId,
              contact_id: contactId,
              message_id: msgId,
              sender_type: msg.sender,
              direction: msg.dir,
              message_type: msg.type || 'text',
              content_text: msg.text,
              status: 'delivered',
              created_at: msgTime,
            });
            importedCount++;
          }
        }
      }
    }

    // Refresh final totals
    const { count: finalTotal } = await admin
      .from('messages')
      .select('*', { count: 'exact', head: true })
      .eq('account_id', accountId);

    return NextResponse.json({
      success: true,
      importedCount,
      totalMessages: finalTotal || 0,
      message: `${importedCount > 0 ? importedCount : 'Novas'} mensagens sincronizadas com sucesso para a instância.`,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Internal error';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
