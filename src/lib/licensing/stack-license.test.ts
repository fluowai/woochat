import { describe, expect, it } from 'vitest';

import {
  generateLicenseKeyPair,
  issueStackLicense,
  verifyStackLicense,
} from './stack-license';

const RESELLER_ID = '11111111-1111-4111-8111-111111111111';
const INSTALLATION_ID = 'stack.acme.example';
const SPKI_PREFIX = '302a300506032b6570032100';
const PKCS8_PREFIX = '302e020100300506032b657004220420';

interface Fixture {
  publicKeyB64: string;
  privateKeyB64: string;
  licenseKey: string;
  jti: string;
}

async function issueFixture(
  validUntil: Date,
  gracePeriodDays: number,
): Promise<Fixture> {
  const pair = await generateLicenseKeyPair();
  const issued = await issueStackLicense({
    privateKeyB64: pair.privateKeyB64,
    resellerId: RESELLER_ID,
    installationId: INSTALLATION_ID,
    mode: 'self_hosted',
    validUntil,
    gracePeriodDays,
    features: { ai: true, flows: 3 },
  });
  return { publicKeyB64: pair.publicKeyB64, privateKeyB64: pair.privateKeyB64, ...issued };
}

function splitKey(licenseKey: string): { payload: string; signature: string } {
  const separator = licenseKey.lastIndexOf('.');
  return {
    payload: licenseKey.slice(0, separator),
    signature: licenseKey.slice(separator + 1),
  };
}

function corruptSignature(signature: string): string {
  const bytes = Buffer.from(signature, 'base64');
  bytes[0] ^= 0xff;
  return bytes.toString('base64');
}

describe('generateLicenseKeyPair', () => {
  it('exports an SPKI public key and a PKCS8 private key', async () => {
    const pair = await generateLicenseKeyPair();
    const publicDer = Buffer.from(pair.publicKeyB64, 'base64');
    const privateDer = Buffer.from(pair.privateKeyB64, 'base64');

    expect(publicDer.length).toBe(44);
    expect(publicDer.subarray(0, 12).toString('hex')).toBe(SPKI_PREFIX);
    expect(privateDer.length).toBe(48);
    expect(privateDer.subarray(0, 16).toString('hex')).toBe(PKCS8_PREFIX);
  });

  it('produces a fresh pair on every call', async () => {
    const first = await generateLicenseKeyPair();
    const second = await generateLicenseKeyPair();
    expect(second.publicKeyB64).not.toBe(first.publicKeyB64);
    expect(second.privateKeyB64).not.toBe(first.privateKeyB64);
  });
});

describe('issueStackLicense / verifyStackLicense', () => {
  it('round-trips a license and returns its claims', async () => {
    const fixture = await issueFixture(new Date(Date.now() + 86_400_000), 7);
    const result = await verifyStackLicense(fixture.licenseKey, {
      publicKeyB64: fixture.publicKeyB64,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.claims.v).toBe(1);
    expect(result.claims.reseller_id).toBe(RESELLER_ID);
    expect(result.claims.installation_id).toBe(INSTALLATION_ID);
    expect(result.claims.jti).toBe(fixture.jti);
    expect(result.claims.mode).toBe('self_hosted');
    expect(result.claims.grace).toBe(7);
    expect(result.claims.features).toEqual({ ai: true, flows: 3 });
    expect(result.claims.exp).toBeGreaterThan(Math.floor(Date.now() / 1000));
    expect(result.claims.iat).toBeLessThanOrEqual(Math.floor(Date.now() / 1000));
  });

  it('canonicalizes the payload with lexicographically sorted keys', async () => {
    const fixture = await issueFixture(new Date(Date.now() + 86_400_000), 1);
    const { payload } = splitKey(fixture.licenseKey);
    expect(Object.keys(JSON.parse(payload) as Record<string, unknown>)).toEqual([
      'exp',
      'features',
      'grace',
      'iat',
      'installation_id',
      'jti',
      'mode',
      'reseller_id',
      'v',
    ]);
  });

  it('rejects a tampered signature', async () => {
    const fixture = await issueFixture(new Date(Date.now() + 86_400_000), 7);
    const { payload, signature } = splitKey(fixture.licenseKey);
    const tampered = `${payload}.${corruptSignature(signature)}`;

    await expect(
      verifyStackLicense(tampered, { publicKeyB64: fixture.publicKeyB64 }),
    ).resolves.toEqual({ ok: false, reason: 'bad_signature' });
  });

  it('rejects an altered payload', async () => {
    const fixture = await issueFixture(new Date(Date.now() + 86_400_000), 7);
    const { payload, signature } = splitKey(fixture.licenseKey);
    const claims = JSON.parse(payload) as Record<string, unknown>;
    claims.installation_id = 'someone-else';
    const altered = `${JSON.stringify(claims)}.${signature}`;

    await expect(
      verifyStackLicense(altered, { publicKeyB64: fixture.publicKeyB64 }),
    ).resolves.toEqual({ ok: false, reason: 'bad_signature' });
  });

  it('rejects a license signed by a different key', async () => {
    const fixture = await issueFixture(new Date(Date.now() + 86_400_000), 7);
    const other = await generateLicenseKeyPair();

    await expect(
      verifyStackLicense(fixture.licenseKey, {
        publicKeyB64: other.publicKeyB64,
      }),
    ).resolves.toEqual({ ok: false, reason: 'bad_signature' });
  });

  it('rejects an expired license without grace', async () => {
    const fixture = await issueFixture(new Date(Date.now() - 3_600_000), 0);

    await expect(
      verifyStackLicense(fixture.licenseKey, {
        publicKeyB64: fixture.publicKeyB64,
      }),
    ).resolves.toEqual({ ok: false, reason: 'expired' });
  });

  it('accepts a license inside its grace window', async () => {
    const fixture = await issueFixture(new Date(Date.now() - 3_600_000), 3);

    await expect(
      verifyStackLicense(fixture.licenseKey, {
        publicKeyB64: fixture.publicKeyB64,
      }),
    ).resolves.toEqual({ ok: true, claims: expect.any(Object) });
  });

  it('rejects a license whose grace window is exhausted', async () => {
    const fixture = await issueFixture(new Date(Date.now() - 10 * 86_400_000), 1);

    await expect(
      verifyStackLicense(fixture.licenseKey, {
        publicKeyB64: fixture.publicKeyB64,
      }),
    ).resolves.toEqual({ ok: false, reason: 'grace_exhausted' });
  });

  it('rejects a jti present in the deny list', async () => {
    const fixture = await issueFixture(new Date(Date.now() + 86_400_000), 7);

    await expect(
      verifyStackLicense(fixture.licenseKey, {
        publicKeyB64: fixture.publicKeyB64,
        denyList: new Set([fixture.jti]),
      }),
    ).resolves.toEqual({ ok: false, reason: 'denied' });
  });

  it('accepts a deny list that does not contain the jti', async () => {
    const fixture = await issueFixture(new Date(Date.now() + 86_400_000), 7);

    await expect(
      verifyStackLicense(fixture.licenseKey, {
        publicKeyB64: fixture.publicKeyB64,
        denyList: new Set(['22222222-2222-4222-8222-222222222222']),
      }),
    ).resolves.toEqual({ ok: true, claims: expect.any(Object) });
  });

  it('rejects a clock that rolled back past the tolerance', async () => {
    const now = new Date();
    const fixture = await issueFixture(new Date(now.getTime() + 86_400_000), 7);

    await expect(
      verifyStackLicense(fixture.licenseKey, {
        publicKeyB64: fixture.publicKeyB64,
        now,
        lastSeen: new Date(now.getTime() + 120_000),
      }),
    ).resolves.toEqual({ ok: false, reason: 'clock_rollback' });
  });

  it('tolerates a rollback inside the 60s window', async () => {
    const now = new Date();
    const fixture = await issueFixture(new Date(now.getTime() + 86_400_000), 7);

    await expect(
      verifyStackLicense(fixture.licenseKey, {
        publicKeyB64: fixture.publicKeyB64,
        now,
        lastSeen: new Date(now.getTime() + 30_000),
      }),
    ).resolves.toEqual({ ok: true, claims: expect.any(Object) });
  });

  it('rejects malformed keys', async () => {
    const fixture = await issueFixture(new Date(Date.now() + 86_400_000), 7);
    const malformed = [
      '',
      'no-separator',
      '.c2lnbmF0dXJl',
      'payload.',
      'not-json.signature',
      'a.b.c',
    ];

    for (const licenseKey of malformed) {
      await expect(
        verifyStackLicense(licenseKey, { publicKeyB64: fixture.publicKeyB64 }),
      ).resolves.toEqual({ ok: false, reason: 'malformed' });
    }
  });

  it('rejects a payload that does not carry v1 claims', async () => {
    const fixture = await issueFixture(new Date(Date.now() + 86_400_000), 7);
    const claims = JSON.stringify({ hello: 'world' });

    await expect(
      verifyStackLicense(`${claims}.c2ln`, {
        publicKeyB64: fixture.publicKeyB64,
      }),
    ).resolves.toEqual({ ok: false, reason: 'malformed' });
  });
});
