import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  BootControlError,
  assertBootControl,
  evaluateBootControl,
} from './boot-gate';
import { __resetLicenseGateCacheForTests } from './license-gate';
import { generateLicenseKeyPair, issueStackLicense } from './stack-license';

const RESELLER_ID = '11111111-1111-4111-8111-111111111111';
const INSTALLATION_ID = 'stack.acme.example';
const STACK_PASSWORD = 'Woodesk-Stack-2026!';

const ENV_KEYS = [
  'LICENSE_KEY',
  'LICENSE_PUBLIC_KEY',
  'INSTALLATION_ID',
  'STACK_ACCESS_PASSWORD',
  'NEXT_PUBLIC_SITE_URL',
  'SITE_URL',
] as const;

let savedEnv: Record<string, string | undefined> = {};

async function validLicense(
  validUntil: Date = new Date(Date.now() + 86_400_000),
  domain?: string,
): Promise<{ licenseKey: string; publicKeyB64: string }> {
  const keys = await generateLicenseKeyPair();
  const issued = await issueStackLicense({
    privateKeyB64: keys.privateKeyB64,
    resellerId: RESELLER_ID,
    installationId: INSTALLATION_ID,
    mode: 'self_hosted',
    domain,
    validUntil,
    gracePeriodDays: 0,
  });
  return { licenseKey: issued.licenseKey, publicKeyB64: keys.publicKeyB64 };
}

describe('boot control', () => {
  beforeEach(() => {
    savedEnv = {};
    for (const key of ENV_KEYS) {
      savedEnv[key] = process.env[key];
      delete process.env[key];
    }
    __resetLicenseGateCacheForTests();
  });

  afterEach(() => {
    for (const key of ENV_KEYS) {
      const value = savedEnv[key];
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
    __resetLicenseGateCacheForTests();
  });

  it('lets an unmanaged instance (no INSTALLATION_ID) boot', async () => {
    const result = await evaluateBootControl();
    expect(result.ok).toBe(true);
    expect(result.managed).toBe(false);
  });

  it('blocks a managed stack that has no license', async () => {
    const result = await evaluateBootControl({
      env: { installationId: INSTALLATION_ID, stackPassword: STACK_PASSWORD },
    });
    expect(result.ok).toBe(false);
    expect(result.managed).toBe(true);
    expect(result.reason).toBe('missing_license_key');
  });

  it('blocks a managed stack whose license key is not configured', async () => {
    const result = await evaluateBootControl({
      env: {
        installationId: INSTALLATION_ID,
        licensePublicKey: 'cHVibGljLWtleQ==',
        stackPassword: STACK_PASSWORD,
      },
    });
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('missing_license_key');
  });

  it('blocks a managed stack whose public key is not configured', async () => {
    const { licenseKey } = await validLicense();
    const result = await evaluateBootControl({
      env: {
        installationId: INSTALLATION_ID,
        licenseKey,
        stackPassword: STACK_PASSWORD,
      },
    });
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('missing_public_key');
  });

  it('blocks a managed stack whose license is expired', async () => {
    const { licenseKey, publicKeyB64 } = await validLicense(
      new Date(Date.now() - 3_600_000),
    );
    const result = await evaluateBootControl({
      env: {
        installationId: INSTALLATION_ID,
        licenseKey,
        licensePublicKey: publicKeyB64,
        stackPassword: STACK_PASSWORD,
      },
    });
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('invalid_license');
  });

  it('blocks a managed stack with no stack password', async () => {
    const { licenseKey, publicKeyB64 } = await validLicense();
    const result = await evaluateBootControl({
      env: {
        installationId: INSTALLATION_ID,
        licenseKey,
        licensePublicKey: publicKeyB64,
      },
    });
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('missing_stack_password');
  });

  it('blocks a managed stack with a weak stack password', async () => {
    const { licenseKey, publicKeyB64 } = await validLicense();
    const result = await evaluateBootControl({
      env: {
        installationId: INSTALLATION_ID,
        licenseKey,
        licensePublicKey: publicKeyB64,
        stackPassword: 'aaaaaaaaaaaaaaaa',
      },
    });
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('invalid_stack_password');
  });

  it('lets a fully licensed managed stack boot', async () => {
    const { licenseKey, publicKeyB64 } = await validLicense();
    const result = await evaluateBootControl({
      env: {
        installationId: INSTALLATION_ID,
        licenseKey,
        licensePublicKey: publicKeyB64,
        stackPassword: STACK_PASSWORD,
      },
    });
    expect(result.ok).toBe(true);
    expect(result.managed).toBe(true);
    expect(result.license?.status).toBe('valid');
  });

  it('throws from assertBootControl when the gate fails', async () => {
    await expect(
      assertBootControl({
        env: { installationId: INSTALLATION_ID, stackPassword: STACK_PASSWORD },
      }),
    ).rejects.toBeInstanceOf(BootControlError);
  });

  it('blocks boot when domain does not match license domain', async () => {
    const { licenseKey, publicKeyB64 } = await validLicense(
      undefined,
      'crm.empresa.com',
    );
    const result = await evaluateBootControl({
      env: {
        installationId: INSTALLATION_ID,
        licenseKey,
        licensePublicKey: publicKeyB64,
        stackPassword: STACK_PASSWORD,
        siteUrl: 'https://outro-site-pirata.com',
      },
    });
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('domain_mismatch');
  });

  it('allows boot when domain matches license domain', async () => {
    const { licenseKey, publicKeyB64 } = await validLicense(
      undefined,
      'crm.empresa.com',
    );
    const result = await evaluateBootControl({
      env: {
        installationId: INSTALLATION_ID,
        licenseKey,
        licensePublicKey: publicKeyB64,
        stackPassword: STACK_PASSWORD,
        siteUrl: 'https://crm.empresa.com:443',
      },
    });
    expect(result.ok).toBe(true);
    expect(result.managed).toBe(true);
  });

  it('throws BootControlError with domain_mismatch on assertion failure', async () => {
    const { licenseKey, publicKeyB64 } = await validLicense(
      undefined,
      'crm.empresa.com',
    );
    await expect(
      assertBootControl({
        env: {
          installationId: INSTALLATION_ID,
          licenseKey,
          licensePublicKey: publicKeyB64,
          stackPassword: STACK_PASSWORD,
          siteUrl: 'https://unauthorized-domain.com',
        },
      }),
    ).rejects.toMatchObject({
      name: 'BootControlError',
      reason: 'domain_mismatch',
    });
  });

  it('does not throw from assertBootControl when the gate passes', async () => {
    const { licenseKey, publicKeyB64 } = await validLicense();
    const result = await assertBootControl({
      env: {
        installationId: INSTALLATION_ID,
        licenseKey,
        licensePublicKey: publicKeyB64,
        stackPassword: STACK_PASSWORD,
      },
    });
    expect(result.ok).toBe(true);
  });
});
