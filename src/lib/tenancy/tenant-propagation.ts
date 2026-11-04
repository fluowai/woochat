export const TENANT_HEADER_SUPABASE_URL = 'x-tenant-supabase-url';
export const TENANT_HEADER_ANON_KEY = 'x-tenant-anon-key';
export const TENANT_COOKIE_NAME = 'woodesk-tenant';
export const TENANT_COOKIE_MAX_AGE_S = 3600;

export interface TenantClientConfig {
  u: string;
  a: string;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(value: string): Uint8Array {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/');
  const padding = '='.repeat((4 - (padded.length % 4)) % 4);
  const binary = atob(padded + padding);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function encodeTenantCookie(config: TenantClientConfig): string {
  return bytesToBase64Url(new TextEncoder().encode(JSON.stringify(config)));
}

export function decodeTenantCookie(value: string): TenantClientConfig | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(
      new TextDecoder().decode(base64UrlToBytes(value.trim())),
    );
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return null;
  }
  const record = parsed as Record<string, unknown>;
  if (typeof record.u !== 'string' || typeof record.a !== 'string') {
    return null;
  }
  if (!record.u || !record.a) {
    return null;
  }
  return { u: record.u, a: record.a };
}

export function readTenantCookie(
  cookieString: string | undefined,
): TenantClientConfig | null {
  if (!cookieString) {
    return null;
  }
  for (const part of cookieString.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) {
      continue;
    }
    if (part.slice(0, eq).trim() !== TENANT_COOKIE_NAME) {
      continue;
    }
    return decodeTenantCookie(part.slice(eq + 1));
  }
  return null;
}
