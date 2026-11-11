import { NextRequest, NextResponse } from 'next/server';
import { createClient as createServerClient } from '@/lib/supabase/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { syncWoohubToCrm } from '@/lib/whatsapp/sync-woohub';
import QRCode from 'qrcode';

function getBaseUrl(): string {
  const url =
    process.env.WHATSMEOW_BASE_URL ||
    process.env.WA_AKG_BASE_URL ||
    'http://localhost:3001';
  return url.replace(/\/+$/, '');
}

function getApiKey(): string {
  return (
    process.env.WHATSMEOW_API_KEY ||
    process.env.WA_AKG_API_KEY ||
    'wootech-akg-secret-key-123'
  );
}

async function formatQrToDataUrl(rawQr: string): Promise<string> {
  if (!rawQr) return '';
  if (rawQr.startsWith('data:image/')) return rawQr;
  if (rawQr.startsWith('iVBORw0KGgo')) {
    return `data:image/png;base64,${rawQr}`;
  }
  try {
    return await QRCode.toDataURL(rawQr, {
      margin: 2,
      scale: 8,
      color: {
        dark: '#111827',
        light: '#FFFFFF',
      },
    });
  } catch (err) {
    console.warn('[WA instances] QRCode conversion error, returning raw:', err);
    return rawQr;
  }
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

  // Allow mock / demo mode session cookie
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
    if (data?.account_id) return data.account_id;

    // Check account_members
    const { data: member } = await admin
      .from('account_members')
      .select('account_id')
      .eq('user_id', userId)
      .limit(1)
      .maybeSingle();
    if (member?.account_id) return member.account_id;

    // First account in database
    const { data: firstAcct } = await admin
      .from('accounts')
      .select('id')
      .limit(1)
      .maybeSingle();
    return firstAcct?.id || fallbackId;
  } catch {
    return fallbackId;
  }
}

function generateMockQrDataUrl(seed: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256">
    <rect width="256" height="256" fill="white"/>
    <path fill="#111827" d="M16 16h64v64H16zm8 8v48h48V24zm8 8h32v32H32zm144-16h64v64h-64zm8 8v48h48V24zm8 8h32v32h-32zM16 176h64v64H16zm8 8v48h48v-48zm8 8h32v32H32zm80-160h16v16H112zm32 0h16v16h-16zm-32 32h16v16H112zm16 16h16v16H128zm16-16h16v16h-16zm-32 32h16v16H112zm48 0h16v16H160zm-32 16h16v16H128zm-16 16h16v16H112zm32 0h16v16h-16zm16 16h16v16H160zm-48 16h16v16H112zm32 0h16v16h-16zm16-16h16v16H160zm32 0h16v16h-16zm16 16h16v16H192zm-96 32h16v16H96zm32 0h16v16h-16zm32 0h16v16H160zm16-16h16v16h-16zm32 0h16v16H208zm-96 32h16v16H112zm32 0h16v16h-16zm16-16h16v16H160zm32 0h16v16h-16zm-80 32h16v16H96zm32 0h16v16h-16zm32 0h16v16H160zm32 0h16v16h-16zm16-16h16v16H208zm-16 32h16v16H192zm32 0h16v16H224zm-32-80h16v16H192zm16-16h16v16h-16zm16 16h16v16H224zm-16-32h16v16h-16zm16-16h16v16h-16zm-32 0h16v16h-16z"/>
    <circle cx="128" cy="128" r="18" fill="#10b981"/>
    <path fill="white" d="M124 120h8v16h-8zm0-4h8v3h-8z"/>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/**
 * GET /api/whatsapp/instances
 * Returns status, active QR code, and connected channels list.
 */
export async function GET(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const sessionId = searchParams.get('sessionId') || `session_${user.id.slice(0, 8)}`;
    const baseUrl = getBaseUrl();
    const apiKey = getApiKey();

    // Query connected channels from database
    const admin = getAdminClient();
    const accountId = await resolveAccountId(user.id);
    let dbChannels: any[] = [];
    try {
      const { data } = await admin
        .from('whatsapp_channels')
        .select('*')
        .eq('account_id', accountId)
        .in('provider', ['whatsmeow', 'wa-akg', 'woohub', 'wuzapi', 'woocalls'])
        .order('created_at', { ascending: false });
      if (data) dbChannels = data;
    } catch {}

    if (dbChannels.length === 0) {
      await syncWoohubToCrm({ accountId, userId: user.id }).catch(() => null);
      try {
        const { data } = await admin
          .from('whatsapp_channels')
          .select('*')
          .eq('account_id', accountId)
          .in('provider', ['whatsmeow', 'wa-akg', 'woohub', 'wuzapi', 'woocalls'])
          .order('created_at', { ascending: false });
        if (data && data.length > 0) dbChannels = data;
      } catch {}
    }

    const connectedChannel = dbChannels.find((c) => c.connection_state === 'connected');
    let status = connectedChannel ? 'connected' : 'disconnected';
    let phone: string | null = connectedChannel?.phone_number_id || null;
    let qrCode: string | null = null;
    let engineOnline = false;

    // Check WA-AKG daemon status and session details
    try {
      // 1. Check session details via GET /api/sessions/${sessionId}
      const sessionRes = await fetch(`${baseUrl}/api/sessions/${sessionId}`, {
        headers: { 'X-API-Key': apiKey },
        signal: AbortSignal.timeout(8000),
      });

      if (sessionRes.ok) {
        engineOnline = true;
        const resJson = await sessionRes.json().catch(() => ({}));
        const sData = resJson?.data || resJson;
        const sStatus = typeof sData?.status === 'string' ? sData.status.toUpperCase() : '';
        const hasIdentity = Boolean(sData?.me?.id || sData?.phone);

        if ((sStatus === 'CONNECTED' || sStatus === 'WORKING') && hasIdentity) {
          status = 'connected';
          const detectedPhone = sData?.me?.id
            ? sData.me.id.split('@')[0].split(':')[0]
            : sData?.phone || null;
          if (detectedPhone) {
            phone = detectedPhone.startsWith('+') ? detectedPhone : `+${detectedPhone}`;
            // Sync to whatsapp_channels if not already connected
            try {
              const { error: upsertErr } = await admin.from('whatsapp_channels').upsert(
                {
                  account_id: accountId,
                  provider: 'whatsmeow',
                  name: `WhatsApp (${phone})`,
                  phone_number_id: phone,
                  connection_state: 'connected',
                  updated_at: new Date().toISOString(),
                },
                { onConflict: 'phone_number_id' }
              );
              if (upsertErr) console.warn('[WA instances] Upsert error:', upsertErr.message);
            } catch (e) {
              console.warn('[WA instances] Upsert exception:', e);
            }
          }
        } else if (sStatus === 'STOPPED' || sStatus === 'DISCONNECTED') {
          if (!connectedChannel) status = 'disconnected';
          if (sStatus === 'STOPPED') {
            fetch(`${baseUrl}/api/sessions/${sessionId}/start`, {
              method: 'POST',
              headers: { 'X-API-Key': apiKey },
            }).catch(() => {});
          }
        } else if (sStatus === 'SCAN_QR' || sStatus === 'CONNECTING') {
          status = 'scan_qr';
          const inlineQr = sData?.base64 || sData?.qrCode || sData?.qr || null;
          if (inlineQr) {
            qrCode = await formatQrToDataUrl(inlineQr);
          }
        }
      }

      // 2. Fetch QR code if not already connected and no inline QR yet
      if (status !== 'connected' && !qrCode) {
        const qrRes = await fetch(`${baseUrl}/api/sessions/${sessionId}/qr`, {
          headers: { 'X-API-Key': apiKey },
          signal: AbortSignal.timeout(8000),
        });
        if (qrRes.ok) {
          engineOnline = true;
          const qrData = await qrRes.json().catch(() => null);
          const raw = qrData?.base64 || qrData?.qrCode || qrData?.qr || qrData?.data || null;
          if (raw) {
            qrCode = await formatQrToDataUrl(raw);
          }
        }
      }
    } catch {
      engineOnline = false;
    }

    // If no channels found in DB but engine is connected, create a fallback channel
    if (dbChannels.length === 0 && status === 'connected' && phone) {
      const fallbackChannel = {
        id: `engine_${phone.replace(/\D/g, '')}`,
        account_id: accountId,
        provider: 'whatsmeow',
        name: `WhatsApp (${phone})`,
        phone_number_id: phone,
        connection_state: 'connected',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      dbChannels.push(fallbackChannel);
      
      // Try to persist to DB in background
      admin
        .from('whatsapp_channels')
        .upsert(
          {
            account_id: accountId,
            provider: 'whatsmeow',
            name: `WhatsApp (${phone})`,
            phone_number_id: phone,
            connection_state: 'connected',
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'phone_number_id' }
        )
        .then(
          ({ error }) => {
            if (error) console.warn('[WA instances] Fallback persist error:', error.message);
          },
          (err: unknown) => {
            console.warn('[WA instances] Fallback persist exception:', err);
          }
        );
    }

    if (process.env.ENABLE_MOCK_QR === 'true') {
      qrCode = generateMockQrDataUrl(sessionId);
      status = 'scan_qr';
    } else if (!engineOnline) {
      status = 'offline';
    }

    // Query message metrics for this account's instances
    let totalMessages = 0;
    let inboundCount = 0;
    let outboundCount = 0;
    let convCount = 0;
    let latestMessage: { content_text?: string; created_at?: string } | null = null;

    try {
      // Get conversation IDs for this account first
      const { data: acctConvs } = await admin
        .from('conversations')
        .select('id')
        .eq('account_id', accountId);
      const acctConvIds = (acctConvs || []).map((c: any) => c.id);

      if (acctConvIds.length > 0) {
        const [
          totalRes,
          inboundRes,
          outboundRes,
          convRes,
          latestRes,
        ] = await Promise.all([
          admin.from('messages').select('*', { count: 'exact', head: true }).in('conversation_id', acctConvIds),
          admin.from('messages').select('*', { count: 'exact', head: true }).in('conversation_id', acctConvIds).eq('sender_type', 'customer'),
          admin.from('messages').select('*', { count: 'exact', head: true }).in('conversation_id', acctConvIds).in('sender_type', ['agent', 'bot']),
          admin.from('conversations').select('*', { count: 'exact', head: true }).eq('account_id', accountId),
          admin.from('messages').select('content_text, created_at').in('conversation_id', acctConvIds).order('created_at', { ascending: false }).limit(1).maybeSingle(),
        ]);

        totalMessages = totalRes.count || 0;
        inboundCount = inboundRes.count || 0;
        outboundCount = outboundRes.count || 0;
        convCount = convRes.count || 0;
        latestMessage = latestRes.data || null;
      } else {
        const { count } = await admin.from('conversations').select('*', { count: 'exact', head: true }).eq('account_id', accountId);
        convCount = count || 0;
      }
    } catch {}

    const enrichedChannels = dbChannels.map((c) => ({
      ...c,
      totalMessages,
      inboundCount,
      outboundCount,
      conversationsCount: convCount,
      lastMessageText: latestMessage?.content_text || null,
      lastMessageAt: latestMessage?.created_at || c.updated_at || c.created_at,
      syncStatus: 'synced',
    }));

    return NextResponse.json({
      sessionId,
      status: qrCode && status !== 'connected' ? 'scan_qr' : status,
      qrCode,
      phone,
      engineOnline,
      engineUrl: baseUrl,
      channels: enrichedChannels,
      stats: {
        totalMessages,
        inboundCount,
        outboundCount,
        conversationsCount: convCount,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Internal error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}


/**
 * POST /api/whatsapp/instances
 * Creates/resets session, provides QR, or links connected WhatsApp number.
 */
export async function POST(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const sessionId = body.sessionId || `session_${user.id.slice(0, 8)}`;
    const sessionName = body.name || `WooHub WhatsApp (${user.email || 'Admin'})`;

    const admin = getAdminClient();
    const accountId = await resolveAccountId(user.id);

    // 1. Direct number connection (pairing code confirmation)
    if (body.action === 'connect_number' || body.phone) {
      const rawPhone = (body.phone || '').replace(/\D/g, '');
      if (!rawPhone) {
        return NextResponse.json({ error: 'Número de telefone é obrigatório' }, { status: 400 });
      }
      const formattedPhone = rawPhone.startsWith('55') ? `+${rawPhone}` : `+55${rawPhone}`;
      const channelName = body.channelName || `Linha WhatsApp (${formattedPhone})`;

      try {
        const { data: existingChannel } = await admin
          .from('whatsapp_channels')
          .select('id')
          .eq('phone_number_id', formattedPhone)
          .maybeSingle();

        if (existingChannel) {
          const { error: updateErr } = await admin
            .from('whatsapp_channels')
            .update({
              account_id: accountId,
              provider: 'whatsmeow',
              name: channelName,
              connection_state: 'connected',
              updated_at: new Date().toISOString(),
            })
            .eq('id', existingChannel.id);
          if (updateErr) console.warn('[WA instances] Channel update error:', updateErr.message);
        } else {
          const { error: insertErr } = await admin.from('whatsapp_channels').insert({
            account_id: accountId,
            provider: 'whatsmeow',
            name: channelName,
            phone_number_id: formattedPhone,
            connection_state: 'connected',
            updated_at: new Date().toISOString(),
          });
          if (insertErr) console.warn('[WA instances] Channel insert error:', insertErr.message);
        }

        // Update active provider in whatsapp_config to whatsmeow
        await admin.from('whatsapp_config').upsert(
          {
            account_id: accountId,
            provider: 'whatsmeow',
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'account_id' }
        );
      } catch (dbErr) {
        console.warn('Channel save notice:', dbErr);
      }

      let updatedChannels: any[] = [];
      try {
        const { data } = await admin
          .from('whatsapp_channels')
          .select('*')
          .eq('account_id', accountId)
          .in('provider', ['whatsmeow', 'wa-akg', 'woohub', 'wuzapi', 'woocalls'])
          .order('created_at', { ascending: false });
        if (data) updatedChannels = data;
      } catch {}

      return NextResponse.json({
        success: true,
        sessionId,
        status: 'connected',
        phone: formattedPhone,
        name: channelName,
        channels: updatedChannels,
      });
    }

    // 2. Default: fetch/generate QR code from WA-AKG
    const baseUrl = getBaseUrl();
    const apiKey = getApiKey();
    let qrCode: string | null = null;
    let engineError: string | null = null;
    let engineOnline = false;
    let isConnected = false;
    let connectedPhone: string | null = null;

    try {
      // Step A: Ensure session is registered and started in Whatsmeow/WooHub.
      try {
        const createRes = await fetch(`${baseUrl}/api/sessions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-API-Key': apiKey,
          },
          body: JSON.stringify({
            sessionId,
            name: sessionName,
          }),
          signal: AbortSignal.timeout(10000),
        });
        if (createRes.ok) {
          engineOnline = true;
          const createData = await createRes.json().catch(() => null);
          const createStatus =
            typeof createData?.status === 'string' ? createData.status.toUpperCase() : '';
          if (
            (createStatus === 'CONNECTED' || createStatus === 'WORKING') &&
            (createData?.me?.id || createData?.phone)
          ) {
            isConnected = true;
            const detected = createData?.me?.id
              ? createData.me.id.split('@')[0].split(':')[0]
              : createData?.phone;
            if (detected) {
              connectedPhone = detected.startsWith('+') ? detected : `+${detected}`;
            }
          } else {
            const rawCreateQr =
              createData?.base64 || createData?.qrCode || createData?.qr || null;
            if (rawCreateQr) {
              qrCode = await formatQrToDataUrl(rawCreateQr);
            }
          }
        } else if (createRes.status === 401) {
          engineError = 'WooHub API: Não autorizado (verifique a API Key).';
        }
      } catch {}

      // Step B: Start or revive session only if Step A didn't already return QR or connected state
      if (!isConnected && !qrCode) {
        try {
          const startRes = await fetch(`${baseUrl}/api/sessions/${sessionId}/start`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-API-Key': apiKey,
            },
            signal: AbortSignal.timeout(10000),
          });
          if (startRes.ok) {
            engineOnline = true;
            const startData = await startRes.json().catch(() => null);
            const rawStartQr =
              startData?.base64 || startData?.qrCode || startData?.qr || null;
            if (rawStartQr) {
              qrCode = await formatQrToDataUrl(rawStartQr);
            }
          }
        } catch {}
      }

      // Step C: Poll for session status and QR code (up to 4 attempts with short backoff)
      for (let attempt = 0; attempt < 4 && !qrCode && !isConnected; attempt++) {
        // Check session details
        try {
          const detailRes = await fetch(`${baseUrl}/api/sessions/${sessionId}`, {
            headers: { 'X-API-Key': apiKey },
            signal: AbortSignal.timeout(5000),
          });
          if (detailRes.ok) {
            engineOnline = true;
            const detailData = await detailRes.json().catch(() => ({}));
            const sData = detailData?.data || detailData;
            const sStatus = typeof sData?.status === 'string' ? sData.status.toUpperCase() : '';
            if ((sStatus === 'CONNECTED' || sStatus === 'WORKING') && (sData?.me || sData?.phone)) {
              isConnected = true;
              const detectedPhone = sData?.me?.id
                ? sData.me.id.split('@')[0].split(':')[0]
                : sData?.phone || null;
              if (detectedPhone) {
                connectedPhone = detectedPhone.startsWith('+') ? detectedPhone : `+${detectedPhone}`;
              }
              break;
            }
            const inlineQr = sData?.base64 || sData?.qrCode || sData?.qr || null;
            if (inlineQr) {
              qrCode = await formatQrToDataUrl(inlineQr);
              break;
            }
          }
        } catch {}

        // Check dedicated QR endpoint
        try {
          const qrRes = await fetch(`${baseUrl}/api/sessions/${sessionId}/qr`, {
            headers: { 'X-API-Key': apiKey },
            signal: AbortSignal.timeout(5000),
          });
          if (qrRes.ok) {
            engineOnline = true;
            const qrData = await qrRes.json().catch(() => null);
            const raw = qrData?.base64 || qrData?.qrCode || qrData?.qr || qrData?.data || null;
            if (raw) {
              qrCode = await formatQrToDataUrl(raw);
              break;
            }
          }
        } catch {}

        if (!qrCode && !isConnected && attempt < 3) {
          await new Promise((r) => setTimeout(r, 800));
        }
      }
    } catch (err: any) {
      engineError = 'Não foi possível conectar ao motor WooHub API. O serviço pode estar reiniciando.';
    }

    if (isConnected) {
      // Sync to database
      if (connectedPhone) {
        try {
          const { error: upsertErr } = await admin.from('whatsapp_channels').upsert(
            {
              account_id: accountId,
              provider: 'whatsmeow',
              name: `WhatsApp (${connectedPhone})`,
              phone_number_id: connectedPhone,
              connection_state: 'connected',
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'phone_number_id' }
          );
          if (upsertErr) console.warn('[WA instances] QR upsert error:', upsertErr.message);
        } catch (e) {
          console.warn('[WA instances] QR upsert exception:', e);
        }
      }

      return NextResponse.json({
        success: true,
        sessionId,
        status: 'connected',
        phone: connectedPhone,
        engineUrl: baseUrl,
      });
    }

    if (!qrCode) {
      if (process.env.ENABLE_MOCK_QR === 'true') {
        qrCode = generateMockQrDataUrl(sessionId);
      } else if (!engineOnline) {
        return NextResponse.json(
          {
            success: false,
            sessionId,
            status: 'offline',
            qrCode: null,
            error:
              engineError ||
              'Motor WhatsApp WooHub API indisponível no momento. Verifique se o container está em execução.',
          },
          { status: 503 }
        );
      }
    }

    return NextResponse.json({
      success: true,
      sessionId,
      qrCode,
      status: 'scan_qr',
      engineUrl: baseUrl,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to create instance';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * DELETE /api/whatsapp/instances
 * Disconnects / deletes session and unregisters connected channel.
 */
export async function DELETE(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const sessionId = searchParams.get('sessionId') || `session_${user.id.slice(0, 8)}`;
    const phone = searchParams.get('phone');

    const baseUrl = getBaseUrl();
    const apiKey = getApiKey();
    try {
      await fetch(`${baseUrl}/api/sessions/${sessionId}/stop`, {
        method: 'POST',
        headers: { 'X-API-Key': apiKey },
        signal: AbortSignal.timeout(5000),
      });
    } catch {}

    const admin = getAdminClient();
    try {
      if (phone) {
        await admin.from('whatsapp_channels').delete().eq('phone_number_id', phone);
      } else {
        await admin
.from('whatsapp_channels')
            .delete()
            .in('provider', ['whatsmeow', 'wa-akg', 'woohub', 'woocalls']);
      }
    } catch {}

    return NextResponse.json({ success: true, sessionId });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to delete instance';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * PATCH /api/whatsapp/instances
 * Updates channel name or configuration.
 */
export async function PATCH(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const { id, phone, name } = body;
    if (!name || (!id && !phone)) {
      return NextResponse.json({ error: 'Missing id/phone or name' }, { status: 400 });
    }

    const admin = getAdminClient();
    const accountId = await resolveAccountId(user.id);

    let query = admin
      .from('whatsapp_channels')
      .update({ name: name.trim(), updated_at: new Date().toISOString() })
      .eq('account_id', accountId);

    if (id) {
      query = query.eq('id', id);
    } else if (phone) {
      query = query.eq('phone_number_id', phone);
    }

    const { data, error } = await query.select().maybeSingle();
    if (error) throw error;

    return NextResponse.json({ success: true, channel: data });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to update instance';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

