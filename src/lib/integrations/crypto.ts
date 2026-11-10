import crypto from 'node:crypto';

/**
 * Tenant Integrations Cryptographic Engine (AES-256-GCM)
 *
 * Encrypts and decrypts sensitive per-tenant API keys and secrets.
 * Features:
 * - Authenticated AES-256-GCM encryption with 12-byte random IV.
 * - Cryptographic binding to tenant via Additional Authenticated Data (AAD = accountId).
 *   This ensures a ciphertext stolen from Tenant A cannot be decrypted under Tenant B.
 * - Master key loaded securely from process.env.ENCRYPTION_KEY (or CREDENTIALS_MASTER_KEY).
 * - Output format: `v1.<iv-b64>.<ciphertext-b64>.<authTag-b64>`
 */

const VERSION = 'v1';
const GCM_IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;
const KEY_LENGTH = 32;

function getEncryptionKey(): Buffer {
  const hex = process.env.ENCRYPTION_KEY;
  if (hex && hex.length === 64) {
    return Buffer.from(hex, 'hex');
  }

  const b64 = process.env.CREDENTIALS_MASTER_KEY;
  if (b64) {
    const buf = Buffer.from(b64, 'base64');
    if (buf.length === KEY_LENGTH) return buf;
  }

  // Fallback for development if keys are not explicitly set
  if (process.env.NODE_ENV !== 'production') {
    return Buffer.alloc(KEY_LENGTH, 0x42);
  }

  throw new Error('Neither valid ENCRYPTION_KEY (64 hex chars) nor CREDENTIALS_MASTER_KEY is configured in the environment.');
}

export function encryptIntegrationCredentials(
  credentials: Record<string, unknown>,
  accountId: string
): string {
  if (!accountId) {
    throw new Error('accountId is required for tenant cryptographic binding.');
  }

  const key = getEncryptionKey();
  const iv = crypto.randomBytes(GCM_IV_LENGTH);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);

  // Bind ciphertext to this specific account_id as AAD
  cipher.setAAD(Buffer.from(`account:${accountId}`, 'utf8'));

  const plaintext = JSON.stringify(credentials);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return `${VERSION}.${iv.toString('base64url')}.${ciphertext.toString('base64url')}.${authTag.toString('base64url')}`;
}

export function decryptIntegrationCredentials(
  encryptedPayload: string,
  accountId: string
): Record<string, unknown> {
  if (!encryptedPayload) return {};
  if (!accountId) {
    throw new Error('accountId is required for tenant cryptographic verification.');
  }

  const parts = encryptedPayload.split('.');
  if (parts.length !== 4 || parts[0] !== VERSION) {
    throw new Error('Invalid or unsupported encrypted credentials format.');
  }

  const [, ivB64, cipherB64, tagB64] = parts;
  const iv = Buffer.from(ivB64, 'base64url');
  const ciphertext = Buffer.from(cipherB64, 'base64url');
  const authTag = Buffer.from(tagB64, 'base64url');

  if (iv.length !== GCM_IV_LENGTH || authTag.length !== AUTH_TAG_LENGTH) {
    throw new Error('Malformed IV or AuthTag in encrypted credentials.');
  }

  const key = getEncryptionKey();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAAD(Buffer.from(`account:${accountId}`, 'utf8'));
  decipher.setAuthTag(authTag);

  try {
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
    return JSON.parse(decrypted);
  } catch {
    throw new Error('Decryption failed: invalid key, wrong account_id or corrupted payload.');
  }
}

/**
 * Mask sensitive credential strings for safe display in the UI.
 * e.g. "sk-proj-1234567890abcdef" -> "sk-p…cdef"
 */
export function maskCredential(val: unknown): string {
  if (typeof val !== 'string' || !val) return '****';
  if (val.length <= 8) return '****';
  return `${val.slice(0, 4)}…${val.slice(-4)}`;
}

/**
 * Return a sanitized copy of a credentials object where all string values are masked.
 */
export function sanitizeCredentials(
  credentials: Record<string, unknown>
): Record<string, unknown> {
  const sanitized: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(credentials)) {
    if (typeof v === 'string') {
      // Don't mask harmless non-secret config fields
      if (['host', 'port', 'secure', 'user', 'email', 'calendarId', 'provider', 'model'].includes(k)) {
        sanitized[k] = v;
      } else {
        sanitized[k] = maskCredential(v);
      }
    } else {
      sanitized[k] = v;
    }
  }
  return sanitized;
}
