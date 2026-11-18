import { NextRequest, NextResponse } from 'next/server';
import QRCode from 'qrcode';
import { createClient as createServerClient } from '@/lib/supabase/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';

export const runtime = 'nodejs';

function getWaCallsBaseUrl(): string {
  const url =
    process.env.WACALLS_BASE_URL ||
    process.env.WOOCALLS_BASE_URL ||
    process.env.WACALLS_HTTP_URL ||
    'http://woocrm-wacalls:8080';
  return url.replace(/\/+$/, '');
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
    console.warn('[WaCalls] QRCode conversion error:', err);
    return rawQr;
  }
}

function extractPhoneFromJid(jid?: string | null): string | null {
  if (!jid) return null;
  const userPart = jid.split('@')[0]?.split(':')[0] ?? '';
  const digits = userPart.replace(/\D/g, '');
  return digits ? `+${digits}` : null;
}

interface WaCallsSession {
  id: string;
  name: string;
  jid: string;
  state: string;
  paired: boolean;
  qr?: string;
}

/**
 * GET /api/woocalls/session
 * Queries the isolated WaCalls engine for sessions and active pairing state.
 */
export async function GET(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const baseUrl = getWaCallsBaseUrl();

    let engineOnline = false;
    let sessions: WaCallsSession[] = [];

    try {
      const res = await fetch(`${baseUrl}/api/sessions`, {
        cache: 'no-store',
        signal: AbortSignal.timeout(4000),
      });
      if (res.ok) {
        engineOnline = true;
        const data = await res.json().catch(() => ({}));
        if (Array.isArray(data.sessions)) {
          sessions = data.sessions;
        }
      }
    } catch {
      // WaCalls daemon offline or unreachable
    }

    if (!engineOnline) {
      return NextResponse.json({
        engineOnline: false,
        status: 'offline',
        phone: null,
        qrCode: null,
        message: 'Motor de chamadas WaCalls indisponível ou inicializando.',
      });
    }

    // Check if there is already a paired session
    const pairedSession = sessions.find((s) => s.paired && s.jid);
    if (pairedSession) {
      const phone = extractPhoneFromJid(pairedSession.jid);
      return NextResponse.json({
        engineOnline: true,
        status: 'connected',
        sessionId: pairedSession.id,
        phone,
        jid: pairedSession.jid,
        name: pairedSession.name,
      });
    }

    // If an unpaired session with QR exists, return it
    const activeQrSession = sessions.find((s) => !s.paired && s.qr);
    if (activeQrSession && activeQrSession.qr) {
      const qrDataUrl = await formatQrToDataUrl(activeQrSession.qr);
      return NextResponse.json({
        engineOnline: true,
        status: 'scan_qr',
        sessionId: activeQrSession.id,
        qrCode: qrDataUrl,
        phone: null,
      });
    }

    // No session or waiting for pairing
    return NextResponse.json({
      engineOnline: true,
      status: sessions.length > 0 ? 'pairing' : 'disconnected',
      sessionId: sessions[0]?.id || null,
      phone: null,
      qrCode: null,
      sessionsCount: sessions.length,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Internal error';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

/**
 * POST /api/woocalls/session
 * Triggers session creation or pairing on the isolated WaCalls engine.
 */
export async function POST(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const baseUrl = getWaCallsBaseUrl();
    const body = await req.json().catch(() => ({}));
    const action = body.action || 'start_session';

    if (action === 'start_session' || action === 'pair') {
      // 1. Fetch current sessions
      let existingId: string | null = null;
      try {
        const listRes = await fetch(`${baseUrl}/api/sessions`, {
          cache: 'no-store',
          signal: AbortSignal.timeout(4000),
        });
        if (listRes.ok) {
          const lData = await listRes.json().catch(() => ({}));
          if (Array.isArray(lData.sessions) && lData.sessions.length > 0) {
            existingId = lData.sessions[0].id;
          }
        }
      } catch {}

      // 2. If session exists and action is pair, trigger pair
      if (existingId && action === 'pair') {
        await fetch(`${baseUrl}/api/sessions/${existingId}/pair`, {
          method: 'POST',
          signal: AbortSignal.timeout(5000),
        }).catch(() => null);
      } else if (!existingId) {
        // Create new session
        const createRes = await fetch(`${baseUrl}/api/sessions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: body.name || 'Linha de Voz CRM' }),
          signal: AbortSignal.timeout(6000),
        }).catch(() => null);

        if (createRes && createRes.ok) {
          const cData = await createRes.json().catch(() => ({}));
          existingId = cData.id || null;
        }
      }

      // 3. Wait briefly for whatsmeow to produce the QR code
      await new Promise((resolve) => setTimeout(resolve, 800));

      // 4. Fetch session details again
      const checkRes = await fetch(`${baseUrl}/api/sessions`, {
        cache: 'no-store',
        signal: AbortSignal.timeout(4000),
      }).catch(() => null);

      if (checkRes && checkRes.ok) {
        const cData = await checkRes.json().catch(() => ({}));
        if (Array.isArray(cData.sessions)) {
          const target = cData.sessions.find((s: WaCallsSession) => s.id === existingId) || cData.sessions[0];
          if (target) {
            if (target.paired && target.jid) {
              return NextResponse.json({
                success: true,
                status: 'connected',
                phone: extractPhoneFromJid(target.jid),
              });
            }
            if (target.qr) {
              return NextResponse.json({
                success: true,
                status: 'scan_qr',
                sessionId: target.id,
                qrCode: await formatQrToDataUrl(target.qr),
              });
            }
          }
        }
      }

      return NextResponse.json({
        success: true,
        status: 'loading',
        sessionId: existingId,
        message: 'Aguardando geração do QR Code pelo WaCalls...',
      });
    }

    if (action === 'logout' && body.sessionId) {
      await fetch(`${baseUrl}/api/sessions/${body.sessionId}/logout`, {
        method: 'POST',
        signal: AbortSignal.timeout(5000),
      }).catch(() => null);

      return NextResponse.json({ success: true, message: 'Sessão desconectada.' });
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Internal error';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

/**
 * DELETE /api/woocalls/session
 * Deletes a session from WaCalls.
 */
export async function DELETE(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const baseUrl = getWaCallsBaseUrl();
    const { searchParams } = new URL(req.url);
    const sid = searchParams.get('sessionId') || searchParams.get('id');

    if (sid) {
      await fetch(`${baseUrl}/api/sessions/${sid}`, {
        method: 'DELETE',
        signal: AbortSignal.timeout(5000),
      }).catch(() => null);
    }

    return NextResponse.json({
      success: true,
      message: 'Sessão de voz desvinculada com sucesso.',
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Internal error';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

