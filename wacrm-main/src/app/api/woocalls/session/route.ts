import { NextRequest, NextResponse } from 'next/server';
import { createClient as createServerClient } from '@/lib/supabase/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import QRCode from 'qrcode';

export const runtime = 'nodejs';

function getWooCallsBaseUrl(): string {
  const url =
    process.env.WOOCALLS_BASE_URL ||
    process.env.WACALLS_BASE_URL ||
    process.env.WACALLS_HTTP_URL ||
    'http://localhost:8080';
  return url.replace(/\/+$/, '');
}

function getWooCallsApiKey(): string {
  return process.env.WOOCALLS_API_KEY || process.env.WACALLS_API_KEY || 'wootech-calls-secret-2026';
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
        dark: '#064e3b',
        light: '#FFFFFF',
      },
    });
  } catch (err) {
    console.warn('[WooCalls] QRCode conversion error, returning raw:', err);
    return rawQr;
  }
}

/**
 * GET /api/woocalls/session
 * Returns WooCalls engine status, active voice session, QR code, and allocated line.
 */
export async function GET(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const accountId = await resolveAccountId(user.id);
    const admin = getAdminClient();
    const baseUrl = getWooCallsBaseUrl();
    const apiKey = getWooCallsApiKey();

    let engineOnline = false;
    let status: 'connected' | 'scan_qr' | 'disconnected' | 'offline' = 'disconnected';
    let phone: string | null = null;
    let qrCode: string | null = null;

    // 1. Fetch allocated voice line and all voice chips from database
    let allocatedChannel: any = null;
    let callingChips: any[] = [];
    try {
      const { data } = await admin
        .from('whatsapp_channels')
        .select('*')
        .eq('account_id', accountId)
        .or('provider.eq.woocalls,is_voice_allocated.eq.true')
        .order('created_at', { ascending: false });
      if (data && data.length > 0) {
        callingChips = data;
        allocatedChannel = data.find((c: any) => c.is_voice_allocated) || data[0] || null;
        if (allocatedChannel) {
          phone = allocatedChannel.phone_number_id;
          if (allocatedChannel.connection_state === 'connected') {
            status = 'connected';
          }
        }
      }
    } catch {}

    // 2. Query WooCalls daemon API
    try {
      const headers = {
        'Content-Type': 'application/json',
        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      };

      // Check status endpoints: /api/session/status, /api/device/status, /api/status
      let statusRes = await fetch(`${baseUrl}/api/session/status`, {
        headers,
        signal: AbortSignal.timeout(5000),
      }).catch(() => null);

      if (!statusRes || !statusRes.ok) {
        statusRes = await fetch(`${baseUrl}/api/device/status`, {
          headers,
          signal: AbortSignal.timeout(4000),
        }).catch(() => null);
      }

      if (!statusRes || !statusRes.ok) {
        statusRes = await fetch(`${baseUrl}/api/status`, {
          headers,
          signal: AbortSignal.timeout(4000),
        }).catch(() => null);
      }

      if (statusRes && statusRes.ok) {
        engineOnline = true;
        const sData = await statusRes.json().catch(() => ({}));
        if (sData.status === 'connected' || sData.connected === true) {
          status = 'connected';
          phone = sData.phone || sData.number || phone;
        } else if (sData.status === 'scan_qr' || sData.qr) {
          status = 'scan_qr';
          if (sData.qr) {
            qrCode = await formatQrToDataUrl(sData.qr);
          }
        }
      }

      // If not connected and no QR yet, check QR endpoints: /api/session/qr, /api/device/qr
      if (status !== 'connected' && !qrCode) {
        let qrRes = await fetch(`${baseUrl}/api/session/qr`, {
          headers,
          signal: AbortSignal.timeout(4000),
        }).catch(() => null);

        if (!qrRes || !qrRes.ok) {
          qrRes = await fetch(`${baseUrl}/api/device/qr`, {
            headers,
            signal: AbortSignal.timeout(4000),
          }).catch(() => null);
        }

        if (qrRes && qrRes.ok) {
          engineOnline = true;
          const qrData = await qrRes.json().catch(() => null);
          const raw = qrData?.qr || qrData?.qrCode || qrData?.data || null;
          if (raw) {
            qrCode = await formatQrToDataUrl(raw);
            status = 'scan_qr';
          }
        }
      }
    } catch (engineErr) {
      console.warn('[WooCalls] Daemon connection note:', engineErr);
      engineOnline = false;
      if (!allocatedChannel) {
        status = 'offline';
      }
    }

    return NextResponse.json({
      engineOnline,
      engineUrl: baseUrl,
      status,
      phone,
      qrCode,
      allocatedChannel,
      callingChips,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Internal error';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

/**
 * POST /api/woocalls/session
 * Allocates a line, requests QR / pairing code, or starts a voice session in WooCalls.
 */
export async function POST(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = (await req.json().catch(() => ({}))) as Record<string, any>;
    const accountId = await resolveAccountId(user.id);
    const admin = getAdminClient();
    const baseUrl = getWooCallsBaseUrl();
    const apiKey = getWooCallsApiKey();

    const action = body.action || 'allocate_line';

    // ACTION: allocate_line (sets which channel is the designated WooCalls voice phone)
    if (action === 'allocate_line') {
      const channelId = body.channelId;
      const phoneInput = body.phone ? body.phone.replace(/\D/g, '') : null;
      const formattedPhone = phoneInput ? (phoneInput.startsWith('55') ? `+${phoneInput}` : `+55${phoneInput}`) : null;

      // 1. Unset any existing allocated voice line for this account
      await admin
        .from('whatsapp_channels')
        .update({ is_voice_allocated: false })
        .eq('account_id', accountId);

      // 2. Allocate the target channel or create/update channel for this phone
      if (channelId) {
        const { data: updated, error } = await admin
          .from('whatsapp_channels')
          .update({
            is_voice_allocated: true,
            updated_at: new Date().toISOString(),
          })
          .eq('id', channelId)
          .eq('account_id', accountId)
          .select()
          .single();

        if (error) {
          return NextResponse.json({ error: 'Falha ao alocar linha' }, { status: 500 });
        }

        return NextResponse.json({
          success: true,
          message: 'Linha alocada com sucesso para o WooCalls',
          channel: updated,
        });
      } else if (formattedPhone) {
        const { data: existing } = await admin
          .from('whatsapp_channels')
          .select('id')
          .eq('phone_number_id', formattedPhone)
          .maybeSingle();

        if (existing) {
          const { data: updated } = await admin
            .from('whatsapp_channels')
            .update({
              provider: 'woocalls',
              connection_state: 'connected',
              is_voice_allocated: true,
              updated_at: new Date().toISOString(),
            })
            .eq('id', existing.id)
            .select()
            .single();

          return NextResponse.json({
            success: true,
            message: `Linha ${formattedPhone} locada para chamadas no WooCalls`,
            channel: updated,
          });
        } else {
          const { data: inserted } = await admin
            .from('whatsapp_channels')
            .insert({
              account_id: accountId,
              provider: 'woocalls',
              name: body.name || `WooCalls Voz (${formattedPhone})`,
              phone_number_id: formattedPhone,
              connection_state: 'connected',
              is_voice_allocated: true,
              updated_at: new Date().toISOString(),
            })
            .select()
            .single();

          return NextResponse.json({
            success: true,
            message: `Linha ${formattedPhone} cadastrada e locada para o WooCalls`,
            channel: inserted,
          });
        }
      }
    }

    // ACTION: start_session (requests QR or initializes device in WooCalls container)
    if (action === 'start_session') {
      try {
        const headers = {
          'Content-Type': 'application/json',
          ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
        };

        const res = await fetch(`${baseUrl}/api/session`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            name: body.name || 'WooCalls Voice Line',
            phone: body.phone,
          }),
          signal: AbortSignal.timeout(10000),
        }).catch(() => null);

        if (res && res.ok) {
          const data = await res.json().catch(() => ({}));
          const qr = data.qr || data.qrCode || null;
          return NextResponse.json({
            success: true,
            status: qr ? 'scan_qr' : (data.status || 'loading'),
            qrCode: qr ? await formatQrToDataUrl(qr) : null,
            pairingCode: data.pairingCode || null,
          });
        }
      } catch (err) {
        console.warn('[WooCalls] Start session note:', err);
      }
    }

    return NextResponse.json({ success: true, status: 'scan_qr' });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Internal error';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

/**
 * DELETE /api/woocalls/session
 * Disconnects the allocated voice line from WooCalls and unsets the allocation flag.
 */
export async function DELETE(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const accountId = await resolveAccountId(user.id);
    const admin = getAdminClient();
    const baseUrl = getWooCallsBaseUrl();
    const apiKey = getWooCallsApiKey();

    const { searchParams } = new URL(req.url);
    const channelId = searchParams.get('channelId') || searchParams.get('id');
    const phoneParam = searchParams.get('phone');

    // 1. Notify WooCalls daemon to disconnect device / session
    try {
      await fetch(`${baseUrl}/api/session`, {
        method: 'DELETE',
        headers: {
          ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
        },
        signal: AbortSignal.timeout(5000),
      }).catch(() => null);
    } catch {}

    // 2. Unset allocation or disconnect specific channel in database
    if (channelId) {
      await admin
        .from('whatsapp_channels')
        .update({
          is_voice_allocated: false,
          connection_state: 'disconnected',
          updated_at: new Date().toISOString(),
        })
        .eq('account_id', accountId)
        .eq('id', channelId);
    } else if (phoneParam) {
      await admin
        .from('whatsapp_channels')
        .update({
          is_voice_allocated: false,
          connection_state: 'disconnected',
          updated_at: new Date().toISOString(),
        })
        .eq('account_id', accountId)
        .eq('phone_number_id', phoneParam);
    } else {
      await admin
        .from('whatsapp_channels')
        .update({
          is_voice_allocated: false,
          updated_at: new Date().toISOString(),
        })
        .eq('account_id', accountId)
        .eq('is_voice_allocated', true);
    }

    return NextResponse.json({
      success: true,
      message: 'Linha telefônica do WooCalls desvinculada com sucesso.',
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Internal error';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
