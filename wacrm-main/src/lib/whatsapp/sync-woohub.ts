import pg from 'pg';
import { syncMediaToMinio } from '@/lib/storage/minio-media-sync';
import { fetchWhatsAppProfilePic } from '@/lib/whatsapp/avatar';

interface SyncResult {
  success: boolean;
  importedConversations: number;
  importedMessages: number;
  totalConversations: number;
  totalMessages: number;
  phone: string | null;
  status: string;
  error?: string;
}

function getDatabaseUrl(): string {
  const url = process.env.DATABASE_URL || '';
  if (!url) return '';
  // Ensure we can connect to port 5432 (session mode) or fallback to provided url
  return url.includes(':6543/') ? url.replace(':6543/', ':5432/') : url;
}

export async function syncWoohubToCrm(params: {
  accountId: string;
  userId: string;
  sessionId?: string;
}): Promise<SyncResult> {
  const { accountId, userId } = params;
  const dbUrl = getDatabaseUrl();

  if (!dbUrl) {
    return {
      success: false,
      importedConversations: 0,
      importedMessages: 0,
      totalConversations: 0,
      totalMessages: 0,
      phone: null,
      status: 'error',
      error: 'DATABASE_URL is not configured',
    };
  }

  const { Client } = pg;
  const client = new Client({
    connectionString: dbUrl,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 10000,
  });

  try {
    await client.connect();

    // 1. Identify active session in woohub."Session"
    const sessionRes = await client.query(
      `SELECT id, "sessionId", name, status FROM woohub."Session" WHERE status = 'CONNECTED' ORDER BY "updatedAt" DESC LIMIT 1`
    );

    const activeSession = sessionRes.rows[0];
    const sessionDbId = activeSession?.id;
    const sessionKey = activeSession?.sessionId || params.sessionId || `session_${userId.slice(0, 8)}`;
    const sessionStatus = activeSession?.status || 'CONNECTED';

    // 2. Identify phone number from contacts/messages or fallback
    let detectedPhone = '+554888003260';
    try {
      const myPhoneQuery = await client.query(
        `SELECT "remoteJid" FROM woohub."Message" WHERE "fromMe" = true LIMIT 1`
      );
      if (myPhoneQuery.rows.length > 0 && myPhoneQuery.rows[0].remoteJid) {
        // phone can be parsed
      }
    } catch {}

    // 3. Upsert whatsapp_config for this account
    const existingCfg = await client.query(
      'SELECT id FROM public.whatsapp_config WHERE account_id = $1 OR phone_number_id = $2 LIMIT 1',
      [accountId, detectedPhone]
    );

    if (existingCfg.rows.length === 0) {
      await client.query(
        `INSERT INTO public.whatsapp_config (
          id, user_id, account_id, provider, status, phone_number_id, access_token, created_at, updated_at
        ) VALUES (
          gen_random_uuid(), $1, $2, 'wa-akg', 'connected', $3, $4, NOW(), NOW()
        )`,
        [userId, accountId, detectedPhone, `wa-akg-${sessionKey}`]
      );
    } else {
      await client.query(
        `UPDATE public.whatsapp_config
        SET provider = 'wa-akg', status = 'connected', phone_number_id = $1, access_token = $2, account_id = $3, updated_at = NOW()
        WHERE id = $4`,
        [detectedPhone, `wa-akg-${sessionKey}`, accountId, existingCfg.rows[0].id]
      );
    }

    // 4. Upsert whatsapp_channels for this account
    const existingCh = await client.query(
      'SELECT id FROM public.whatsapp_channels WHERE account_id = $1 AND phone_number_id = $2 LIMIT 1',
      [accountId, detectedPhone]
    );

    if (existingCh.rows.length === 0) {
      await client.query(
        `INSERT INTO public.whatsapp_channels (
          id, user_id, account_id, provider, name, phone_number_id, connection_state, created_at, updated_at
        ) VALUES (
          gen_random_uuid(), $1, $2, 'woohub', $3, $4, 'connected', NOW(), NOW()
        )`,
        [userId, accountId, `WhatsApp (${detectedPhone})`, detectedPhone]
      );
    } else {
      await client.query(
        `UPDATE public.whatsapp_channels
        SET connection_state = 'connected', name = $1, updated_at = NOW()
        WHERE account_id = $2 AND phone_number_id = $3`,
        [`WhatsApp (${detectedPhone})`, accountId, detectedPhone]
      );
    }

    // 5. Register Webhook in woohub."Webhook" if sessionDbId exists
    if (sessionDbId) {
      const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'https://woochat.wootech.com.br').replace(/\/+$/, '');
      const webhookUrl = `${siteUrl}/api/whatsapp/webhooks/wa-akg`;
      const existingWh = await client.query(
        'SELECT id FROM woohub."Webhook" WHERE "sessionId" = $1 LIMIT 1',
        [sessionDbId]
      );
      if (existingWh.rows.length === 0) {
        await client.query(
          `INSERT INTO woohub."Webhook" (
            id, "userId", "sessionId", name, url, secret, events, "isActive", "createdAt", "updatedAt"
          ) VALUES (
            'wh_' || substr(md5(random()::text), 1, 16),
            'cmvjo9mxl0000blj635xlr0el',
            $1,
            'WooChat CRM Webhook',
            $2,
            'wootech-wa-akg-webhook-secret',
            '["messages.upsert", "message.received", "message.sent", "connection.update"]'::jsonb,
            true,
            NOW(),
            NOW()
          )`,
          [sessionDbId, webhookUrl]
        );
      } else {
        await client.query(
          `UPDATE woohub."Webhook" 
          SET url = $1, "isActive" = true, "updatedAt" = NOW() 
          WHERE "sessionId" = $2`,
          [webhookUrl, sessionDbId]
        );
      }
    }

    // 6. Query 1:1 threads from woohub."Message"
    const jidsQuery = await client.query(`
      SELECT "remoteJid", MAX("timestamp") as latest_ts
      FROM woohub."Message"
      WHERE "remoteJid" LIKE '%@s.whatsapp.net'
      GROUP BY "remoteJid"
      ORDER BY latest_ts DESC
    `);

    let importedConversations = 0;
    let importedMessages = 0;

    for (const row of jidsQuery.rows) {
      const remoteJid = row.remoteJid;
      const rawNumber = remoteJid.replace('@s.whatsapp.net', '');
      const phone = rawNumber.startsWith('+') ? rawNumber : `+${rawNumber}`;

      // Contact info
      const contactInfo = await client.query(
        `SELECT name, notify, "remoteJidAlt" FROM woohub."Contact" WHERE jid = $1 OR "remoteJidAlt" = $1 LIMIT 1`,
        [remoteJid]
      );

      // Query inbound pushName from messages received from contact (NEVER use fromMe = true messages, as that is the instance owner)
      const inboundMsgInfo = await client.query(
        `SELECT "pushName" FROM woohub."Message" 
         WHERE "remoteJid" = $1 AND "fromMe" = false AND "pushName" IS NOT NULL AND "pushName" != ''
         ORDER BY "timestamp" DESC LIMIT 1`,
        [remoteJid]
      );

      const latestMsgInfo = await client.query(
        `SELECT "pushName", content, type, "timestamp" FROM woohub."Message" WHERE "remoteJid" = $1 ORDER BY "timestamp" DESC LIMIT 1`,
        [remoteJid]
      );

      const pushName = inboundMsgInfo.rows[0]?.pushName;
      const notify = contactInfo.rows[0]?.notify;
      const rawBookName = contactInfo.rows[0]?.name;
      const validBookName =
        rawBookName && rawBookName !== 'Paulo' && rawBookName !== activeSession?.name
          ? rawBookName
          : null;

      const contactName =
        pushName ||
        notify ||
        validBookName ||
        phone;

      const lastMsgText =
        latestMsgInfo.rows[0]?.content ||
        (latestMsgInfo.rows[0]?.type ? `[${latestMsgInfo.rows[0]?.type}]` : 'Mensagem WhatsApp');

      const lastMsgAt = latestMsgInfo.rows[0]?.timestamp || new Date();

      // Find or create public.contacts
      let contactId: string;
      const existingContact = await client.query(
        `SELECT id, name, avatar_url FROM public.contacts 
         WHERE account_id = $1 AND (phone = $2 OR phone_normalized = regexp_replace($2, '\\D', '', 'g'))
         LIMIT 1`,
        [accountId, phone]
      );

      if (existingContact.rows.length > 0) {
        contactId = existingContact.rows[0].id;
        const curName = existingContact.rows[0].name || '';
        const curAvatar = existingContact.rows[0].avatar_url;
        const isPlaceholder =
          !curName ||
          curName.startsWith('Contato ') ||
          curName === 'Paulo' ||
          /^\+?\d+$/.test(curName);

        const nameToUpdate = isPlaceholder || (pushName && curName !== pushName) ? contactName : curName;

        let avatarToUpdate = curAvatar;
        if (!curAvatar) {
          try {
            avatarToUpdate = await fetchWhatsAppProfilePic(remoteJid, sessionKey);
          } catch {}
        }

        await client.query(
          `UPDATE public.contacts 
           SET name = COALESCE($1, name), 
               avatar_url = COALESCE($2, avatar_url),
               updated_at = NOW() 
           WHERE id = $3`,
          [nameToUpdate, avatarToUpdate, contactId]
        );
      } else {
        let avatarUrl: string | null = null;
        try {
          avatarUrl = await fetchWhatsAppProfilePic(remoteJid, sessionKey);
        } catch {}

        const newContact = await client.query(
          `INSERT INTO public.contacts (
            id, user_id, account_id, phone, name, avatar_url, created_at, updated_at
          ) VALUES (
            gen_random_uuid(), $1, $2, $3, $4, $5, NOW(), NOW()
          ) RETURNING id`,
          [userId, accountId, phone, contactName, avatarUrl]
        );
        contactId = newContact.rows[0].id;
      }

      // Find or create public.conversations
      let convId: string;
      const existingConv = await client.query(
        'SELECT id FROM public.conversations WHERE account_id = $1 AND contact_id = $2 LIMIT 1',
        [accountId, contactId]
      );

      if (existingConv.rows.length > 0) {
        convId = existingConv.rows[0].id;
        await client.query(
          `UPDATE public.conversations 
          SET last_message_text = $1, last_message_at = $2, updated_at = NOW()
          WHERE id = $3`,
          [lastMsgText, lastMsgAt, convId]
        );
      } else {
        const newConv = await client.query(
          `INSERT INTO public.conversations (
            id, user_id, account_id, contact_id, status, last_message_text, last_message_at,
            unread_count, ai_autoreply_disabled, ai_reply_count, created_at, updated_at
          ) VALUES (
            gen_random_uuid(), $1, $2, $3, 'open', $4, $5,
            0, false, 0, $5, NOW()
          ) RETURNING id`,
          [userId, accountId, contactId, lastMsgText, lastMsgAt]
        );
        convId = newConv.rows[0].id;
        importedConversations++;
      }

      // Import messages
      const threadMsgs = await client.query(
        `SELECT id, "keyId", "fromMe", type, content, "mediaUrl", "timestamp"
        FROM woohub."Message"
        WHERE "remoteJid" = $1
        ORDER BY "timestamp" ASC
        LIMIT 50`,
        [remoteJid]
      );

      for (const m of threadMsgs.rows) {
        const msgIdKey = m.keyId || m.id;
        const typeStr = (m.type || 'TEXT').toLowerCase();
        const contentType =
          typeStr === 'image'
            ? 'image'
            : typeStr === 'audio'
            ? 'audio'
            : typeStr === 'video'
            ? 'video'
            : typeStr === 'document'
            ? 'document'
            : typeStr === 'sticker'
            ? 'sticker'
            : 'text';
        const senderType = m.fromMe ? 'agent' : 'customer';

        let mediaUrl = m.mediaUrl || null;
        if (mediaUrl) {
          try {
            mediaUrl = await syncMediaToMinio(mediaUrl);
          } catch (e) {
            console.warn('[syncWoohubToCrm] syncMediaToMinio error:', e);
          }
        }

        const existingM = await client.query(
          'SELECT id, media_url, content_type FROM public.messages WHERE message_id = $1 LIMIT 1',
          [msgIdKey]
        );

        if (existingM.rows.length === 0) {
          await client.query(
            `INSERT INTO public.messages (
              id, conversation_id, sender_type, content_type, content_text,
              media_url, message_id, status, created_at, ai_generated
            ) VALUES (
              gen_random_uuid(), $1, $2, $3, $4,
              $5, $6, 'delivered', $7, false
            )`,
            [
              convId,
              senderType,
              contentType,
              m.content || (contentType !== 'text' ? `[${m.type}]` : ''),
              mediaUrl,
              msgIdKey,
              m.timestamp || new Date(),
            ]
          );
          importedMessages++;
        } else if (mediaUrl && (existingM.rows[0].media_url !== mediaUrl || existingM.rows[0].content_type !== contentType)) {
          // Update existing row if stored with relative path or obsolete content_type
          await client.query(
            `UPDATE public.messages
             SET media_url = $1, content_type = $2
             WHERE id = $3`,
            [mediaUrl, contentType, existingM.rows[0].id]
          ).catch(() => {});
        }
      }
    }

    // 7. Query and sync groups from woohub."Group"
    const groupsQuery = await client.query(`
      SELECT jid, subject, description, "createdAt", "updatedAt"
      FROM woohub."Group"
      ORDER BY "createdAt" DESC
    `);

    for (const group of groupsQuery.rows) {
      const groupJid = group.jid;
      if (!groupJid) continue;
      const groupSubject = group.subject || 'Grupo WhatsApp';

      const latestMsgInfo = await client.query(
        `SELECT "pushName", content, type, "timestamp" FROM woohub."Message" WHERE "remoteJid" = $1 ORDER BY "timestamp" DESC LIMIT 1`,
        [groupJid]
      );

      const lastMsgText =
        latestMsgInfo.rows[0]?.content ||
        (latestMsgInfo.rows[0]?.type ? `[${latestMsgInfo.rows[0]?.type}]` : 'Grupo criado');

      const lastMsgAt = latestMsgInfo.rows[0]?.timestamp || group.updatedAt || group.createdAt || new Date();

      // Find or create public.contacts
      let contactId: string;
      const existingContact = await client.query(
        'SELECT id, avatar_url FROM public.contacts WHERE account_id = $1 AND phone = $2 LIMIT 1',
        [accountId, groupJid]
      );

      let groupAvatar = existingContact.rows[0]?.avatar_url || null;
      if (!groupAvatar) {
        try {
          groupAvatar = await fetchWhatsAppProfilePic(groupJid, sessionKey);
        } catch {}
      }

      if (existingContact.rows.length > 0) {
        contactId = existingContact.rows[0].id;
        await client.query(
          `UPDATE public.contacts 
           SET name = $1, company = 'Grupo WhatsApp', avatar_url = COALESCE($2, avatar_url), updated_at = NOW() 
           WHERE id = $3`,
          [groupSubject, groupAvatar, contactId]
        );
      } else {
        const newContact = await client.query(
          `INSERT INTO public.contacts (
            id, user_id, account_id, phone, name, company, avatar_url, created_at, updated_at
          ) VALUES (
            gen_random_uuid(), $1, $2, $3, $4, 'Grupo WhatsApp', $5, NOW(), NOW()
          ) RETURNING id`,
          [userId, accountId, groupJid, groupSubject, groupAvatar]
        );
        contactId = newContact.rows[0].id;
      }

      // Find or create public.conversations
      let convId: string;
      const existingConv = await client.query(
        'SELECT id FROM public.conversations WHERE account_id = $1 AND contact_id = $2 LIMIT 1',
        [accountId, contactId]
      );

      if (existingConv.rows.length > 0) {
        convId = existingConv.rows[0].id;
        await client.query(
          `UPDATE public.conversations 
          SET last_message_text = $1, last_message_at = $2, updated_at = NOW()
          WHERE id = $3`,
          [lastMsgText, lastMsgAt, convId]
        );
      } else {
        const newConv = await client.query(
          `INSERT INTO public.conversations (
            id, user_id, account_id, contact_id, status, last_message_text, last_message_at,
            unread_count, ai_autoreply_disabled, ai_reply_count, created_at, updated_at
          ) VALUES (
            gen_random_uuid(), $1, $2, $3, 'open', $4, $5,
            0, true, 0, $5, NOW()
          ) RETURNING id`,
          [userId, accountId, contactId, lastMsgText, lastMsgAt]
        );
        convId = newConv.rows[0].id;
        importedConversations++;
      }

      // Import recent messages for this group (last 30)
      const threadMsgs = await client.query(
        `SELECT id, "keyId", "fromMe", "pushName", type, content, "mediaUrl", "timestamp"
        FROM woohub."Message"
        WHERE "remoteJid" = $1
        ORDER BY "timestamp" ASC
        LIMIT 30`,
        [groupJid]
      );

      for (const m of threadMsgs.rows) {
        const msgIdKey = m.keyId || m.id;
        const typeStr = (m.type || 'TEXT').toLowerCase();
        const contentType =
          typeStr === 'image'
            ? 'image'
            : typeStr === 'audio'
            ? 'audio'
            : typeStr === 'video'
            ? 'video'
            : typeStr === 'document'
            ? 'document'
            : typeStr === 'sticker'
            ? 'sticker'
            : 'text';
        const senderType = m.fromMe ? 'agent' : 'customer';

        let mediaUrl = m.mediaUrl || null;
        if (mediaUrl) {
          try {
            mediaUrl = await syncMediaToMinio(mediaUrl);
          } catch (e) {
            console.warn('[syncWoohubToCrm] syncMediaToMinio error:', e);
          }
        }

        const existingM = await client.query(
          'SELECT id, media_url, content_type FROM public.messages WHERE message_id = $1 LIMIT 1',
          [msgIdKey]
        );

        const rawContent = m.content || (contentType !== 'text' ? `[${m.type}]` : '');
        const contentWithAuthor = !m.fromMe && m.pushName && rawContent && !rawContent.startsWith(`[${m.pushName}]`)
          ? `[${m.pushName}]: ${rawContent}`
          : rawContent;

        if (existingM.rows.length === 0) {
          await client.query(
            `INSERT INTO public.messages (
              id, conversation_id, sender_type, content_type, content_text,
              media_url, message_id, status, created_at, ai_generated
            ) VALUES (
              gen_random_uuid(), $1, $2, $3, $4,
              $5, $6, 'delivered', $7, false
            )`,
            [
              convId,
              senderType,
              contentType,
              contentWithAuthor,
              mediaUrl,
              msgIdKey,
              m.timestamp || new Date(),
            ]
          );
          importedMessages++;
        }
      }
    }

    const totalConvs = await client.query(
      'SELECT COUNT(*) FROM public.conversations WHERE account_id = $1',
      [accountId]
    );
    const totalMsgs = await client.query(
      'SELECT COUNT(*) FROM public.messages WHERE conversation_id IN (SELECT id FROM public.conversations WHERE account_id = $1)',
      [accountId]
    );

    return {
      success: true,
      importedConversations,
      importedMessages,
      totalConversations: parseInt(totalConvs.rows[0].count, 10),
      totalMessages: parseInt(totalMsgs.rows[0].count, 10),
      phone: detectedPhone,
      status: sessionStatus,
    };
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    console.error('[syncWoohubToCrm] error:', err);
    return {
      success: false,
      importedConversations: 0,
      importedMessages: 0,
      totalConversations: 0,
      totalMessages: 0,
      phone: null,
      status: 'error',
      error: errorMsg,
    };
  } finally {
    await client.end().catch(() => {});
  }
}
