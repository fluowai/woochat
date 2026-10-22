import { NextRequest, NextResponse } from 'next/server';
import { createClient as createServerClient } from '@/lib/supabase/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import QRCode from 'qrcode';

function getBaseUrl(): string {
  const url = process.env.WA_AKG_BASE_URL || 'http://localhost:3001';
  return url.replace(/\/+$/, '');
}

function getApiKey(): string {
  return process.env.WA_AKG_API_KEY || '';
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
      .eq('id', userId)
      .maybeSingle();
    return data?.account_id || fallbackId;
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
        .in('provider', ['wa-akg', 'woohub', 'evolution', 'wuzapi'])
        .order('created_at', { ascending: false });
      if (data) dbChannels = data;
    } catch {}

    const connectedChannel = dbChannels.find((c) => c.connection_state === 'connected');
    let status = connectedChannel ? 'connected' : 'disconnected';
    let phone: string | null = connectedChannel?.phone_number_id || null;
    let qrCode: string | null = null;
    let engineOnline = false;

    // Check WA-AKG daemon status if available
    try {
      const qrRes = await fetch(`${baseUrl}/api/sessions/${sessionId}/qr`, {
        headers: { 'X-API-Key': apiKey },
        signal: AbortSignal.timeout(8000),
      });
      if (qrRes.ok) {
        engineOnline = true;
        const qrData = await qrRes.json().catch(() => null);
        const raw = qrData?.qr || qrData?.qrCode || qrData?.data || null;
        if (raw) {
          qrCode = await formatQrToDataUrl(raw);
        }
      }

      const statusRes = await fetch(`${baseUrl}/api/sessions/${sessionId}/status`, {
        headers: { 'X-API-Key': apiKey },
        signal: AbortSignal.timeout(8000),
      });
      if (statusRes.ok) {
        engineOnline = true;
        const statusData = await statusRes.json().catch(() => ({}));
        status = statusData?.status || (qrCode ? 'scan_qr' : status);
        if (statusData?.phone) phone = statusData.phone;
      }
    } catch {
      engineOnline = false;
    }

    // Never return mock QR unless explicitly enabled in environment
    if (!qrCode && status !== 'connected') {
      if (process.env.ENABLE_MOCK_QR === 'true') {
        qrCode = generateMockQrDataUrl(sessionId);
        status = 'scan_qr';
      } else if (!engineOnline) {
        status = 'offline';
      }
    }

    return NextResponse.json({
      sessionId,
      status: qrCode && status !== 'connected' ? 'scan_qr' : status,
      qrCode,
      phone,
      engineOnline,
      engineUrl: baseUrl,
      channels: dbChannels,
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

    // 1. Direct number connection (simulated pairing or pairing code confirmation)
    if (body.action === 'connect_number' || body.phone) {
      const rawPhone = (body.phone || '11988442211').replace(/\D/g, '');
      const formattedPhone = rawPhone.startsWith('55') ? `+${rawPhone}` : `+55${rawPhone}`;
      const channelName = body.channelName || `Linha WhatsApp (${formattedPhone})`;

      try {
        const { data: existingChannel } = await admin
          .from('whatsapp_channels')
          .select('id')
          .eq('phone_number_id', formattedPhone)
          .maybeSingle();

        if (existingChannel) {
          await admin
            .from('whatsapp_channels')
            .update({
              provider: 'woohub',
              name: channelName,
              connection_state: 'connected',
              updated_at: new Date().toISOString(),
            })
            .eq('id', existingChannel.id);
        } else {
          await admin.from('whatsapp_channels').insert({
            account_id: accountId,
            provider: 'woohub',
            name: channelName,
            phone_number_id: formattedPhone,
            connection_state: 'connected',
            updated_at: new Date().toISOString(),
          });
        }

        // Update active provider in whatsapp_config to wa-akg/woohub
        await admin.from('whatsapp_config').upsert(
          {
            account_id: accountId,
            provider: 'wa-akg',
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
          .in('provider', ['wa-akg', 'woohub', 'evolution', 'wuzapi'])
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
        signal: AbortSignal.timeout(12000),
      });

      if (createRes.ok) {
        const createData = await createRes.json().catch(() => ({}));
        const raw = createData?.qr || createData?.qrCode || createData?.data || null;
        if (raw) {
          qrCode = await formatQrToDataUrl(raw);
        } else {
          // If session created without inline QR, fetch from the QR endpoint
          const qrRes = await fetch(`${baseUrl}/api/sessions/${sessionId}/qr`, {
            headers: { 'X-API-Key': apiKey },
            signal: AbortSignal.timeout(8000),
          });
          if (qrRes.ok) {
            const qrData = await qrRes.json().catch(() => null);
            const rawQr = qrData?.qr || qrData?.qrCode || qrData?.data || null;
            if (rawQr) {
              qrCode = await formatQrToDataUrl(rawQr);
            }
          }
        }
      } else {
        const errText = await createRes.text().catch(() => '');
        engineError = `Motor WA-AKG HTTP ${createRes.status}: ${errText || createRes.statusText}`;
      }
    } catch (err: any) {
      engineError = `Falha ao conectar no motor WA-AKG em ${baseUrl} (${err?.message || 'timeout/offline'})`;
    }

    if (!qrCode) {
      if (process.env.ENABLE_MOCK_QR === 'true') {
        qrCode = generateMockQrDataUrl(sessionId);
      } else {
        return NextResponse.json(
          {
            success: false,
            sessionId,
            status: 'offline',
            qrCode: null,
            engineUrl: baseUrl,
            error:
              engineError ||
              `Motor WhatsApp (WA-AKG) indisponível em ${baseUrl}. Inicie o container woocrm-wa-akg na porta 3001.`,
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
      await fetch(`${baseUrl}/api/sessions/${sessionId}`, {
        method: 'DELETE',
        headers: { 'X-API-Key': apiKey },
        signal: AbortSignal.timeout(1200),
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
          .in('provider', ['wa-akg', 'woohub']);
      }
    } catch {}

    return NextResponse.json({ success: true, sessionId });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to delete instance';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
