import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { maskSecret } from '@/lib/crypto/secrets';
import { __resetRateLimitForTests } from '@/lib/rate-limit';

import { generateLicenseKeyPair, issueStackLicense } from './stack-license';
import { handleLicenseVerify } from './verify-request';

const audits: Array<Record<string, unknown>> = [];
const stackUpserts: Array<Record<string, unknown>> = [];
let denyList: ReadonlySet<string> | null = new Set();

vi.mock('@/lib/licensing/deny-list', () => ({
  loadLicenseDenyList: vi.fn(async () => denyList),
  loadLicenseDenyListVersion: vi.fn(async () => 7),
}));

vi.mock('@/lib/saas/audit', () => ({
  recordAuditLog: vi.fn(
    async (_client: unknown, input: Record<string, unknown>) => {
      audits.push(input);
      return true;
    },
  ),
}));

vi.mock('@/lib/flows/admin-client', () => ({
  supabaseAdmin: () => ({
    from: (table: string) => {
      const builder: Record<string, unknown> = {};
      const chain = () => builder;
      for (const method of ['select', 'eq', 'update']) {
        builder[method] = vi.fn(chain);
      }
      builder.upsert = vi.fn((payload: Record<string, unknown>) => {
        if (table === 'stacks') stackUpserts.push(payload);
        return builder;
      });
      builder.then = (resolve: (value: unknown) => unknown) =>
        resolve({ data: null, error: null });
      return builder;
    },
  }),
}));

const RESELLER_ID = '11111111-1111-4111-8111-111111111111';
const INSTALLATION_ID = 'verify-stack-1';
const CLIENT_IP = '203.0.113.10';

let publicKeyB64 = '';
let privateKeyB64 = '';

function verifyRequest(
  body: Record<string, unknown>,
  ip = CLIENT_IP,
): Promise<Response> {
  return handleLicenseVerify(
    new Request('http://localhost/api/platform/licenses/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': ip },
      body: JSON.stringify(body),
    }),
  );
}

async function issueLicenseKey(): Promise<string> {
  const issued = await issueStackLicense({
    privateKeyB64,
    resellerId: RESELLER_ID,
    installationId: INSTALLATION_ID,
    mode: 'self_hosted',
    validUntil: new Date(Date.now() + 86_400_000),
    gracePeriodDays: 7,
  });
  return issued.licenseKey;
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  return (await response.json()) as Record<string, unknown>;
}

describe('handleLicenseVerify', () => {
  beforeAll(async () => {
    const pair = await generateLicenseKeyPair();
    publicKeyB64 = pair.publicKeyB64;
    privateKeyB64 = pair.privateKeyB64;
  });

  beforeEach(() => {
    audits.length = 0;
    stackUpserts.length = 0;
    denyList = new Set();
    __resetRateLimitForTests();
    process.env.LICENSE_PUBLIC_KEY = publicKeyB64;
  });

  afterEach(() => {
    delete process.env.LICENSE_PUBLIC_KEY;
  });

  it('accepts a valid license and records the heartbeat', async () => {
    const licenseKey = await issueLicenseKey();

    const response = await verifyRequest({
      license_key: licenseKey,
      installation_id: INSTALLATION_ID,
    });

    expect(response.status).toBe(200);
    const body = await readJson(response);
    expect(body.ok).toBe(true);
    expect((body.claims as { installation_id: string }).installation_id).toBe(
      INSTALLATION_ID,
    );
    expect(stackUpserts).toHaveLength(1);
    expect(stackUpserts[0]).toMatchObject({
      installation_id: INSTALLATION_ID,
      reseller_id: RESELLER_ID,
      status: 'active',
    });
    expect(audits).toHaveLength(0);
  });

  it('accepts a valid license without an installation hint', async () => {
    const licenseKey = await issueLicenseKey();

    const response = await verifyRequest({ license_key: licenseKey });

    expect(response.status).toBe(200);
    expect((await readJson(response)).ok).toBe(true);
  });

  it('rejects a license bound to another installation', async () => {
    const licenseKey = await issueLicenseKey();

    const response = await verifyRequest({
      license_key: licenseKey,
      installation_id: 'another-installation',
    });

    expect(response.status).toBe(403);
    expect(await readJson(response)).toEqual({
      ok: false,
      reason: 'installation_mismatch',
    });
    expect(stackUpserts).toHaveLength(0);
    expect(audits[0]?.action).toBe('license.verify_failed');
  });

  it('rejects a tampered key without leaking it in the audit trail', async () => {
    const licenseKey = await issueLicenseKey();
    const separator = licenseKey.lastIndexOf('.');
    const payload = licenseKey.slice(0, separator);
    const signature = Buffer.from(licenseKey.slice(separator + 1), 'base64');
    signature[0] ^= 0xff;
    const tampered = `${payload}.${signature.toString('base64')}`;
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    try {
      const response = await verifyRequest({ license_key: tampered });

      expect(response.status).toBe(401);
      expect(await readJson(response)).toEqual({
        ok: false,
        reason: 'bad_signature',
      });
      const serialized = JSON.stringify(audits);
      expect(serialized).not.toContain(tampered);
      const details = audits[0]?.details as Record<string, unknown>;
      expect(details.license_key_masked).toBe(maskSecret(tampered));
      expect(details.license_key_masked).not.toBe(tampered);
      expect(warn.mock.calls.flat().join(' ')).not.toContain(tampered);
    } finally {
      warn.mockRestore();
    }
  });

  it('rejects a jti present in the deny list', async () => {
    const licenseKey = await issueLicenseKey();
    const payload = JSON.parse(
      licenseKey.slice(0, licenseKey.lastIndexOf('.')),
    ) as { jti: string };
    denyList = new Set([payload.jti]);

    const response = await verifyRequest({ license_key: licenseKey });

    expect(response.status).toBe(401);
    expect(await readJson(response)).toEqual({ ok: false, reason: 'denied' });
    expect(stackUpserts).toHaveLength(0);
  });

  it('rejects a request without a license key', async () => {
    const response = await verifyRequest({ installation_id: INSTALLATION_ID });

    expect(response.status).toBe(400);
    expect(await readJson(response)).toEqual({ ok: false, reason: 'malformed' });
  });

  it('reports unconfigured when the public key env is missing', async () => {
    const licenseKey = await issueLicenseKey();
    delete process.env.LICENSE_PUBLIC_KEY;

    const response = await verifyRequest({ license_key: licenseKey });

    expect(response.status).toBe(503);
    expect(await readJson(response)).toEqual({
      ok: false,
      reason: 'unconfigured',
    });
  });

  it('reports a server error when the deny list cannot be loaded', async () => {
    const licenseKey = await issueLicenseKey();
    denyList = null;

    const response = await verifyRequest({ license_key: licenseKey });

    expect(response.status).toBe(500);
    expect(await readJson(response)).toEqual({
      ok: false,
      reason: 'server_error',
    });
  });

  it('rate limits a single IP to 30 requests per minute', async () => {
    const licenseKey = await issueLicenseKey();

    for (let i = 0; i < 30; i++) {
      const response = await verifyRequest({ license_key: licenseKey });
      expect(response.status).toBe(200);
    }

    const blocked = await verifyRequest({ license_key: licenseKey });
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get('X-RateLimit-Limit')).toBe('30');

    const otherIp = await verifyRequest({ license_key: licenseKey }, '198.51.100.7');
    expect(otherIp.status).toBe(200);
  });
});
