import { describe, expect, it } from 'vitest';
import {
  Secret,
  decryptSecret,
  encryptSecret,
  generateDek,
  getMasterKey,
  maskSecret,
  unwrapDek,
  wrapDek,
} from './secrets';

process.env.CREDENTIALS_MASTER_KEY = Buffer.from(
  new Uint8Array(32).fill(7),
).toString('base64');

function tamper(encoded: string, byteIndex: number): string {
  const payload = Buffer.from(encoded.slice('v1.'.length), 'base64');
  payload[byteIndex] ^= 0xff;
  return `v1.${payload.toString('base64')}`;
}

describe('getMasterKey', () => {
  it('decodes the env var to 32 bytes', () => {
    const key = getMasterKey();
    expect(key).toBeInstanceOf(Uint8Array);
    expect(key.length).toBe(32);
  });

  it('throws when the env var is missing', () => {
    const saved = process.env.CREDENTIALS_MASTER_KEY;
    delete process.env.CREDENTIALS_MASTER_KEY;
    try {
      expect(() => getMasterKey()).toThrow(/CREDENTIALS_MASTER_KEY is not set/);
    } finally {
      process.env.CREDENTIALS_MASTER_KEY = saved;
    }
  });

  it('throws when the env var is not valid base64', () => {
    const saved = process.env.CREDENTIALS_MASTER_KEY;
    process.env.CREDENTIALS_MASTER_KEY = '!!!not-base64!!!';
    try {
      expect(() => getMasterKey()).toThrow(/not valid base64/);
    } finally {
      process.env.CREDENTIALS_MASTER_KEY = saved;
    }
  });

  it('throws when the env var does not decode to 32 bytes', () => {
    const saved = process.env.CREDENTIALS_MASTER_KEY;
    process.env.CREDENTIALS_MASTER_KEY = Buffer.from(new Uint8Array(16)).toString(
      'base64',
    );
    try {
      expect(() => getMasterKey()).toThrow(/exactly 32 bytes/);
    } finally {
      process.env.CREDENTIALS_MASTER_KEY = saved;
    }
  });
});

describe('encryptSecret / decryptSecret', () => {
  it('roundtrips a plaintext with AAD', async () => {
    const ct = await encryptSecret('service-role-key', 'reseller:abc');
    expect(ct.startsWith('v1.')).toBe(true);
    expect(await decryptSecret(ct, 'reseller:abc')).toBe('service-role-key');
  });

  it('uses a fresh IV per encrypt so identical plaintexts differ', async () => {
    const a = await encryptSecret('same input', 'aad');
    const b = await encryptSecret('same input', 'aad');
    expect(a).not.toBe(b);
    expect(await decryptSecret(a, 'aad')).toBe('same input');
    expect(await decryptSecret(b, 'aad')).toBe('same input');
  });

  it('roundtrips an empty string', async () => {
    const ct = await encryptSecret('', 'aad');
    expect(await decryptSecret(ct, 'aad')).toBe('');
  });

  it('roundtrips multibyte UTF-8', async () => {
    const plaintext = 'token-✓-🔐-žąsis';
    const ct = await encryptSecret(plaintext, 'aad');
    expect(await decryptSecret(ct, 'aad')).toBe(plaintext);
  });

  it('fails when the AAD does not match', async () => {
    const ct = await encryptSecret('secret', 'aad-one');
    await expect(decryptSecret(ct, 'aad-two')).rejects.toThrow(
      /wrong AAD|tampered/,
    );
  });

  it('fails when a ciphertext byte is tampered with', async () => {
    const ct = await encryptSecret('secret', 'aad');
    await expect(decryptSecret(tamper(ct, 12), 'aad')).rejects.toThrow(
      /tampered/,
    );
  });

  it('fails when the version prefix is wrong', async () => {
    await expect(decryptSecret('v2.abcd', 'aad')).rejects.toThrow(
      /unsupported format/,
    );
  });

  it('fails on a payload shorter than IV plus tag', async () => {
    await expect(decryptSecret('v1.AAAAAA', 'aad')).rejects.toThrow(
      /too short/,
    );
  });
});

describe('wrapDek / unwrapDek', () => {
  it('roundtrips a 32-byte DEK', async () => {
    const dek = generateDek();
    const wrapped = await wrapDek(dek, 'reseller:xyz');
    const unwrapped = await unwrapDek(wrapped, 'reseller:xyz');
    expect(unwrapped).toEqual(dek);
  });

  it('fails when the wrapped DEK is tampered with', async () => {
    const wrapped = await wrapDek(generateDek(), 'aad');
    const payload = Buffer.from(wrapped.slice('v1.'.length), 'base64');
    await expect(
      unwrapDek(tamper(wrapped, payload.length - 1), 'aad'),
    ).rejects.toThrow(/tampered/);
  });

  it('fails when the AAD does not match', async () => {
    const wrapped = await wrapDek(generateDek(), 'aad-one');
    await expect(unwrapDek(wrapped, 'aad-two')).rejects.toThrow(
      /wrong AAD|tampered/,
    );
  });

  it('rejects a DEK that is not 32 bytes', async () => {
    await expect(wrapDek(new Uint8Array(16), 'aad')).rejects.toThrow(
      /exactly 32 bytes/,
    );
  });
});

describe('generateDek', () => {
  it('returns 32 random bytes', () => {
    const a = generateDek();
    const b = generateDek();
    expect(a).toBeInstanceOf(Uint8Array);
    expect(a.length).toBe(32);
    expect(Buffer.from(a).equals(Buffer.from(b))).toBe(false);
  });
});

describe('Secret', () => {
  it('redacts toString and toJSON', () => {
    const s = new Secret('hunter2');
    expect(s.toString()).toBe('[redacted]');
    expect(s.toJSON()).toBe('[redacted]');
  });

  it('redacts JSON.stringify output including wrapped values', () => {
    const s = new Secret('hunter2');
    expect(JSON.stringify(s)).toBe('"[redacted]"');
    expect(JSON.stringify({ key: s })).toBe('{"key":"[redacted]"}');
  });

  it('exposes no enumerable own properties', () => {
    const s = new Secret('hunter2');
    expect(Object.keys(s)).toEqual([]);
    expect({ ...s }).toEqual({});
  });

  it('reveals the original value', () => {
    expect(new Secret('hunter2').reveal()).toBe('hunter2');
    expect(new Secret(42).reveal()).toBe(42);
  });
});

describe('maskSecret', () => {
  it('masks values of 8 characters or fewer entirely', () => {
    expect(maskSecret('')).toBe('****');
    expect(maskSecret('abc')).toBe('****');
    expect(maskSecret('abcdefgh')).toBe('****');
  });

  it('keeps the first 4 and last 4 characters of longer values', () => {
    expect(maskSecret('abcdefghi')).toBe('abcd…fghi');
    expect(maskSecret('sk_live_0123456789abcdef')).toBe('sk_l…cdef');
  });
});
