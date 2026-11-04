const VERSION_PREFIX = 'v1.';
const MASTER_KEY_BYTES = 32;
const IV_BYTES = 12;
const TAG_BYTES = 16;
const DEK_BYTES = 32;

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

export function getMasterKey(): Uint8Array {
  const raw = process.env.CREDENTIALS_MASTER_KEY;
  if (!raw) {
    throw new Error('CREDENTIALS_MASTER_KEY is not set');
  }
  let bytes: Uint8Array;
  try {
    bytes = base64ToBytes(raw);
  } catch {
    throw new Error('CREDENTIALS_MASTER_KEY is not valid base64');
  }
  if (bytes.length !== MASTER_KEY_BYTES) {
    throw new Error(
      `CREDENTIALS_MASTER_KEY must decode to exactly ${MASTER_KEY_BYTES} bytes, got ${bytes.length}`,
    );
  }
  return bytes;
}

async function importMasterKey(): Promise<CryptoKey> {
  const raw = getMasterKey();
  return globalThis.crypto.subtle.importKey(
    'raw',
    raw as BufferSource,
    { name: 'AES-GCM' },
    false,
    ['encrypt', 'decrypt'],
  );
}

async function encryptBytes(plain: Uint8Array, aad: string): Promise<string> {
  const key = await importMasterKey();
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const ciphertext = new Uint8Array(
    await globalThis.crypto.subtle.encrypt(
      {
        name: 'AES-GCM',
        iv: iv as BufferSource,
        additionalData: new TextEncoder().encode(aad),
      },
      key,
      plain as BufferSource,
    ),
  );
  const payload = new Uint8Array(iv.length + ciphertext.length);
  payload.set(iv, 0);
  payload.set(ciphertext, iv.length);
  return VERSION_PREFIX + bytesToBase64(payload);
}

async function decryptBytes(encoded: string, aad: string): Promise<Uint8Array> {
  if (!encoded.startsWith(VERSION_PREFIX)) {
    throw new Error('Encrypted payload has an unsupported format');
  }
  let payload: Uint8Array;
  try {
    payload = base64ToBytes(encoded.slice(VERSION_PREFIX.length));
  } catch {
    throw new Error('Encrypted payload is not valid base64');
  }
  if (payload.length < IV_BYTES + TAG_BYTES) {
    throw new Error(
      `Encrypted payload is too short: expected at least ${IV_BYTES + TAG_BYTES} bytes, got ${payload.length}`,
    );
  }
  const key = await importMasterKey();
  const iv = payload.subarray(0, IV_BYTES);
  const ciphertext = payload.subarray(IV_BYTES);
  try {
    const plain = await globalThis.crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: iv as BufferSource,
        additionalData: new TextEncoder().encode(aad),
      },
      key,
      ciphertext as BufferSource,
    );
    return new Uint8Array(plain);
  } catch {
    throw new Error(
      'Decryption failed: wrong master key, wrong AAD, or tampered data',
    );
  }
}

export async function encryptSecret(plain: string, aad: string): Promise<string> {
  return encryptBytes(new TextEncoder().encode(plain), aad);
}

export async function decryptSecret(encoded: string, aad: string): Promise<string> {
  return new TextDecoder().decode(await decryptBytes(encoded, aad));
}

export function generateDek(): Uint8Array {
  return globalThis.crypto.getRandomValues(new Uint8Array(DEK_BYTES));
}

export async function wrapDek(plainDek: Uint8Array, aad: string): Promise<string> {
  if (plainDek.length !== DEK_BYTES) {
    throw new Error(`DEK must be exactly ${DEK_BYTES} bytes, got ${plainDek.length}`);
  }
  return encryptBytes(plainDek, aad);
}

export async function unwrapDek(encoded: string, aad: string): Promise<Uint8Array> {
  const bytes = await decryptBytes(encoded, aad);
  if (bytes.length !== DEK_BYTES) {
    throw new Error(`Decrypted DEK must be exactly ${DEK_BYTES} bytes, got ${bytes.length}`);
  }
  return bytes;
}

const secretValues = new WeakMap<Secret<unknown>, unknown>();

export class Secret<T> {
  constructor(value: T) {
    secretValues.set(this, value);
    Object.freeze(this);
  }

  reveal(): T {
    if (!secretValues.has(this)) {
      throw new Error('Secret value is missing');
    }
    return secretValues.get(this) as T;
  }

  toString(): string {
    return '[redacted]';
  }

  toJSON(): string {
    return '[redacted]';
  }
}

export function maskSecret(s: string): string {
  if (s.length <= 8) {
    return '****';
  }
  return `${s.slice(0, 4)}…${s.slice(-4)}`;
}
