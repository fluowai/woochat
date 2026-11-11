import { NextRequest } from 'next/server';
import QRCode from 'qrcode';
import { createClient as createServerClient } from '@/lib/supabase/server';

export interface WaCallsSessionInfo {
  id: string;
  name: string;
  jid: string;
  state: string;
  paired: boolean;
  qr?: string;
}

export interface WaCallsHistoryRow {
  sessionId: string;
  callId: string;
  owner?: string | null;
  direction: 'outbound' | 'inbound';
  peer: string;
  startedAt: number;
  status: string;
  endedAt?: number;
  endReason?: string;
}

export function getWaCallsBaseUrl(): string {
  const url =
    process.env.WOOCALLS_BASE_URL ||
    process.env.WACALLS_BASE_URL ||
    process.env.WACALLS_HTTP_URL ||
    'http://localhost:8080';
  return url.replace(/\/+$/, '');
}

export function getWaCallsApiKey(): string {
  return process.env.WOOCALLS_API_KEY || process.env.WACALLS_API_KEY || '';
}

export function getWaCallsIceServers(): Array<{ urls: string }> {
  const raw =
    process.env.WACALLS_STUN_URLS ||
    process.env.NEXT_PUBLIC_WACALLS_STUN_URLS ||
    'stun:stun.l.google.com:19302';
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
    .map((urls) => ({ urls }));
}

export function getWaCallsHeaders(clientId?: string | null): Record<string, string> {
  const apiKey = getWaCallsApiKey();
  return {
    'Content-Type': 'application/json',
    ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
    ...(clientId ? { 'X-Client-Id': clientId } : {}),
  };
}

export function extractPhoneFromJid(jid?: string | null): string | null {
  if (!jid) return null;
  const userPart = jid.split('@')[0]?.split(':')[0] ?? '';
  const digits = userPart.replace(/\D/g, '');
  return digits ? `+${digits}` : null;
}

export async function formatQrToDataUrl(rawQr: string): Promise<string> {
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

export async function getAuthenticatedCallsUser(req: NextRequest) {
  try {
    const supabase = await createServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) return user;
  } catch {
    // ignore auth check failure and check dev cookie below
  }

  if (process.env.NODE_ENV !== 'production') {
    const mockCookie = req.cookies.get('woodesk-mock-auth')?.value;
    if (mockCookie) {
      return {
        id: 'mock-user-admin-01',
        email: 'admin@woodesk.com',
        user_metadata: { full_name: 'Administrador Wootech' },
      };
    }
  }

  return null;
}

export async function fetchWaCallsSessions(timeoutMs = 5000): Promise<WaCallsSessionInfo[]> {
  const baseUrl = getWaCallsBaseUrl();
  const res = await fetch(`${baseUrl}/api/sessions`, {
    headers: getWaCallsHeaders(),
    cache: 'no-store',
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    throw new Error(`WaCalls /api/sessions returned ${res.status}`);
  }
  const data = (await res.json().catch(() => ({}))) as { sessions?: WaCallsSessionInfo[] };
  return Array.isArray(data.sessions) ? data.sessions : [];
}

export async function resolvePairedWaCallsSession(
  preferredSessionOrPhone?: string | null,
): Promise<WaCallsSessionInfo | null> {
  const sessions = await fetchWaCallsSessions();
  const paired = sessions.filter((s) => s.paired);
  if (paired.length === 0) return null;

  if (!preferredSessionOrPhone) {
    return paired[0];
  }

  const normalizedPref = preferredSessionOrPhone.replace(/\D/g, '');
  const exact = paired.find(
    (s) =>
      s.id === preferredSessionOrPhone ||
      s.jid === preferredSessionOrPhone ||
      (normalizedPref &&
        extractPhoneFromJid(s.jid)?.replace(/\D/g, '') === normalizedPref),
  );

  return exact ?? paired[0];
}

