import { randomUUID } from 'node:crypto';

const ED25519: { name: 'Ed25519' } = { name: 'Ed25519' };
const CLOCK_TOLERANCE_S = 60;
const SECONDS_PER_DAY = 86_400;

export interface StackLicenseClaims {
  v: 1;
  reseller_id: string;
  installation_id: string;
  jti: string;
  mode: 'hosted' | 'self_hosted';
  domain?: string | null;
  exp: number;
  grace: number;
  features: Record<string, unknown>;
  iat: number;
}

export type StackLicenseVerifyReason =
  | 'malformed'
  | 'bad_signature'
  | 'expired'
  | 'grace_exhausted'
  | 'denied'
  | 'clock_rollback';

export type StackLicenseVerifyResult =
  | { ok: true; claims: StackLicenseClaims }
  | { ok: false; reason: StackLicenseVerifyReason };

export interface IssueStackLicenseParams {
  privateKeyB64: string;
  resellerId: string;
  installationId: string;
  mode: 'hosted' | 'self_hosted';
  domain?: string | null;
  validUntil: Date;
  gracePeriodDays: number;
  features?: Record<string, unknown>;
}

export interface VerifyStackLicenseOptions {
  publicKeyB64: string;
  now?: Date;
  denyList?: ReadonlySet<string>;
  lastSeen?: Date;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function canonicalize(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    const json = JSON.stringify(value);
    return json === undefined ? 'null' : json;
  }
  if (Array.isArray(value)) {
    return `[${value.map(canonicalize).join(',')}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, entryValue]) => entryValue !== undefined)
    .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0));
  const body = entries
    .map(([key, entryValue]) => `${JSON.stringify(key)}:${canonicalize(entryValue)}`)
    .join(',');
  return `{${body}}`;
}

export function normalizeDomain(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//i, '')
    .replace(/\/.*$/, '')
    .replace(/:\d+$/, '');
}

function isStackLicenseClaims(value: unknown): value is StackLicenseClaims {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const claims = value as Record<string, unknown>;
  return (
    claims.v === 1 &&
    typeof claims.reseller_id === 'string' &&
    claims.reseller_id.length > 0 &&
    typeof claims.installation_id === 'string' &&
    claims.installation_id.length > 0 &&
    typeof claims.jti === 'string' &&
    claims.jti.length > 0 &&
    (claims.mode === 'hosted' || claims.mode === 'self_hosted') &&
    (claims.domain === undefined || claims.domain === null || typeof claims.domain === 'string') &&
    typeof claims.exp === 'number' &&
    Number.isFinite(claims.exp) &&
    typeof claims.grace === 'number' &&
    Number.isFinite(claims.grace) &&
    claims.grace >= 0 &&
    typeof claims.features === 'object' &&
    claims.features !== null &&
    !Array.isArray(claims.features) &&
    typeof claims.iat === 'number' &&
    Number.isFinite(claims.iat)
  );
}

async function importPrivateKey(privateKeyB64: string): Promise<CryptoKey> {
  const raw = base64ToBytes(privateKeyB64);
  return globalThis.crypto.subtle.importKey(
    'pkcs8',
    raw as BufferSource,
    ED25519,
    true,
    ['sign'],
  );
}

async function importPublicKey(publicKeyB64: string): Promise<CryptoKey> {
  const raw = base64ToBytes(publicKeyB64);
  return globalThis.crypto.subtle.importKey(
    'spki',
    raw as BufferSource,
    ED25519,
    true,
    ['verify'],
  );
}

export async function generateLicenseKeyPair(): Promise<{
  publicKeyB64: string;
  privateKeyB64: string;
}> {
  const pair = await globalThis.crypto.subtle.generateKey(ED25519, true, [
    'sign',
    'verify',
  ]);
  const publicRaw = await globalThis.crypto.subtle.exportKey('spki', pair.publicKey);
  const privateRaw = await globalThis.crypto.subtle.exportKey(
    'pkcs8',
    pair.privateKey,
  );
  return {
    publicKeyB64: bytesToBase64(new Uint8Array(publicRaw)),
    privateKeyB64: bytesToBase64(new Uint8Array(privateRaw)),
  };
}

export async function issueStackLicense(
  params: IssueStackLicenseParams,
): Promise<{ licenseKey: string; jti: string }> {
  const exp = Math.floor(params.validUntil.getTime() / 1000);
  if (!Number.isFinite(exp)) {
    throw new Error('validUntil must be a valid Date');
  }
  const cleanDomain = params.domain ? normalizeDomain(params.domain) : null;
  const claims: StackLicenseClaims = {
    v: 1,
    reseller_id: params.resellerId,
    installation_id: params.installationId,
    jti: randomUUID(),
    mode: params.mode,
    ...(cleanDomain ? { domain: cleanDomain } : {}),
    exp,
    grace: Math.max(0, Math.trunc(params.gracePeriodDays)),
    features: params.features ?? {},
    iat: Math.floor(Date.now() / 1000),
  };
  const payload = canonicalize(claims);
  const key = await importPrivateKey(params.privateKeyB64);
  const signature = await globalThis.crypto.subtle.sign(
    ED25519,
    key,
    new TextEncoder().encode(payload),
  );
  return { licenseKey: `${payload}.${bytesToBase64(new Uint8Array(signature))}`, jti: claims.jti };
}

export async function verifyStackLicense(
  licenseKey: string,
  opts: VerifyStackLicenseOptions,
): Promise<StackLicenseVerifyResult> {
  const separator = licenseKey.lastIndexOf('.');
  if (separator <= 0 || separator === licenseKey.length - 1) {
    return { ok: false, reason: 'malformed' };
  }
  const payload = licenseKey.slice(0, separator);
  const signature = licenseKey.slice(separator + 1);

  let parsed: unknown;
  try {
    parsed = JSON.parse(payload);
  } catch {
    return { ok: false, reason: 'malformed' };
  }
  if (!isStackLicenseClaims(parsed)) {
    return { ok: false, reason: 'malformed' };
  }
  const claims = parsed;

  let verified = false;
  try {
    const key = await importPublicKey(opts.publicKeyB64);
    verified = await globalThis.crypto.subtle.verify(
      ED25519,
      key,
      base64ToBytes(signature) as BufferSource,
      new TextEncoder().encode(payload),
    );
  } catch {
    return { ok: false, reason: 'bad_signature' };
  }
  if (!verified) {
    return { ok: false, reason: 'bad_signature' };
  }

  if (opts.denyList?.has(claims.jti)) {
    return { ok: false, reason: 'denied' };
  }

  const now = opts.now ?? new Date();
  if (opts.lastSeen && now.getTime() < opts.lastSeen.getTime() - CLOCK_TOLERANCE_S * 1000) {
    return { ok: false, reason: 'clock_rollback' };
  }

  const nowSeconds = Math.floor(now.getTime() / 1000);
  if (nowSeconds > claims.exp) {
    if (claims.grace <= 0) {
      return { ok: false, reason: 'expired' };
    }
    if (nowSeconds > claims.exp + claims.grace * SECONDS_PER_DAY) {
      return { ok: false, reason: 'grace_exhausted' };
    }
  }

  return { ok: true, claims };
}
