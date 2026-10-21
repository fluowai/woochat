import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  __resetLicenseGateCacheForTests,
  getLicenseGateState,
} from './license-gate';
import { generateLicenseKeyPair, issueStackLicense } from './stack-license';

const ENV_KEYS = ['LICENSE_KEY', 'LICENSE_PUBLIC_KEY', 'INSTALLATION_ID'] as const;
const RESELLER_ID = '11111111-1111-4111-8111-111111111111';
const INSTALLATION_ID = 'gate-installation-1';

interface KeyFixture {
  publicKeyB64: string;
  privateKeyB64: string;
}

let savedEnv: Record<string, string | undefined> = {};

async function issueKey(
  keys: KeyFixture,
  validUntil: Date,
  gracePeriodDays: number,
): Promise<string> {
  const issued = await issueStackLicense({
    privateKeyB64: keys.privateKeyB64,
    resellerId: RESELLER_ID,
    installationId: INSTALLATION_ID,
    mode: 'hosted',
    validUntil,
    gracePeriodDays,
  });
  return issued.licenseKey;
}

function configureEnv(licenseKey: string, publicKeyB64: string): void {
  process.env.LICENSE_KEY = licenseKey;
  process.env.LICENSE_PUBLIC_KEY = publicKeyB64;
}

describe('getLicenseGateState', () => {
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

  it('reports unconfigured when LICENSE_KEY is missing', async () => {
    const state = await getLicenseGateState();
    expect(state.status).toBe('unconfigured');
    expect(state.reason).toBe('missing_license_key');
    expect(state.claims).toBeUndefined();
  });

  it('reports unconfigured when LICENSE_PUBLIC_KEY is missing', async () => {
    const keys = await generateLicenseKeyPair();
    process.env.LICENSE_KEY = await issueKey(
      keys,
      new Date(Date.now() + 86_400_000),
      0,
    );

    const state = await getLicenseGateState();
    expect(state.status).toBe('unconfigured');
    expect(state.reason).toBe('missing_public_key');
  });

  it('reports valid for an active license', async () => {
    const keys = await generateLicenseKeyPair();
    configureEnv(
      await issueKey(keys, new Date(Date.now() + 86_400_000), 0),
      keys.publicKeyB64,
    );

    const state = await getLicenseGateState();
    expect(state.status).toBe('valid');
    expect(state.mode).toBe('hosted');
    expect(state.claims?.installation_id).toBe(INSTALLATION_ID);
    expect(state.reason).toBeUndefined();
  });

  it('reports grace while past exp but inside the grace window', async () => {
    const now = new Date();
    const keys = await generateLicenseKeyPair();
    configureEnv(
      await issueKey(keys, new Date(now.getTime() - 3_600_000), 5),
      keys.publicKeyB64,
    );

    const state = await getLicenseGateState({ now });
    expect(state.status).toBe('grace');
    expect(state.claims?.grace).toBe(5);
  });

  it('reports invalid for an expired license at the injected now', async () => {
    const now = new Date();
    const keys = await generateLicenseKeyPair();
    configureEnv(
      await issueKey(keys, new Date(now.getTime() - 3_600_000), 0),
      keys.publicKeyB64,
    );

    const state = await getLicenseGateState({ now });
    expect(state.status).toBe('invalid');
    expect(state.reason).toBe('expired');
    expect(state.claims).toBeUndefined();
  });

  it('reports invalid when the key was signed by another pair', async () => {
    const issuer = await generateLicenseKeyPair();
    const other = await generateLicenseKeyPair();
    configureEnv(
      await issueKey(issuer, new Date(Date.now() + 86_400_000), 0),
      other.publicKeyB64,
    );

    const state = await getLicenseGateState();
    expect(state.status).toBe('invalid');
    expect(state.reason).toBe('bad_signature');
  });

  it('caches the computed state for the cache window', async () => {
    const keys = await generateLicenseKeyPair();
    configureEnv(
      await issueKey(keys, new Date(Date.now() + 86_400_000), 0),
      keys.publicKeyB64,
    );

    const first = await getLicenseGateState();
    const second = await getLicenseGateState();
    expect(second).toBe(first);
  });

  it('bypasses the cache when now is injected', async () => {
    const keys = await generateLicenseKeyPair();
    configureEnv(
      await issueKey(keys, new Date(Date.now() + 86_400_000), 0),
      keys.publicKeyB64,
    );

    const cached = await getLicenseGateState();
    const injected = await getLicenseGateState({ now: new Date() });
    expect(injected).not.toBe(cached);
    expect(injected.status).toBe('valid');
  });
});
