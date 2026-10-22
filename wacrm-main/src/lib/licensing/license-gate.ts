import { getLastSeen, recordLastSeen } from './last-seen';
import {
  verifyStackLicense,
  type StackLicenseClaims,
  type StackLicenseVerifyReason,
} from './stack-license';

export type LicenseGateStatus = 'valid' | 'grace' | 'invalid' | 'unconfigured';
export type LicenseGateMode = 'hosted' | 'self_hosted';

export interface LicenseGateState {
  mode: LicenseGateMode;
  status: LicenseGateStatus;
  claims?: StackLicenseClaims;
  reason?: StackLicenseVerifyReason | 'missing_license_key' | 'missing_public_key';
}

export interface LicenseGateOptions {
  now?: Date;
  /**
   * Overrides for the license configuration. When provided, the computed
   * state is never cached — the cache is keyed by the process env, and a
   * caller with a different env (the boot gate, tests) would otherwise
   * read another installation's state.
   */
  env?: {
    licenseKey?: string | undefined;
    publicKeyB64?: string | undefined;
    installationId?: string | undefined;
  };
}

const CACHE_TTL_MS = 5 * 60_000;

let cache: { state: LicenseGateState; cachedAt: number } | null = null;

async function computeState(
  now: Date,
  env?: LicenseGateOptions['env'],
): Promise<LicenseGateState> {
  const licenseKey = env?.licenseKey ?? process.env.LICENSE_KEY;
  const publicKeyB64 = env?.publicKeyB64 ?? process.env.LICENSE_PUBLIC_KEY;
  if (!licenseKey) {
    return { mode: 'hosted', status: 'unconfigured', reason: 'missing_license_key' };
  }
  if (!publicKeyB64) {
    return { mode: 'hosted', status: 'unconfigured', reason: 'missing_public_key' };
  }

  const installationId = env?.installationId ?? process.env.INSTALLATION_ID;
  const lastSeen = installationId ? await getLastSeen(installationId) : null;

  const result = await verifyStackLicense(licenseKey, {
    publicKeyB64,
    now,
    lastSeen: lastSeen ?? undefined,
  });
  if (!result.ok) {
    return { mode: 'hosted', status: 'invalid', reason: result.reason };
  }

  if (installationId) {
    await recordLastSeen(installationId, now);
  }

  const inGrace = Math.floor(now.getTime() / 1000) > result.claims.exp;
  return {
    mode: result.claims.mode,
    status: inGrace ? 'grace' : 'valid',
    claims: result.claims,
  };
}

export async function getLicenseGateState(
  options: LicenseGateOptions = {},
): Promise<LicenseGateState> {
  const useCache = !options.now && !options.env;
  if (useCache && cache && Date.now() - cache.cachedAt < CACHE_TTL_MS) {
    return cache.state;
  }
  const state = await computeState(options.now ?? new Date(), options.env);
  if (useCache) {
    cache = { state, cachedAt: Date.now() };
  }
  return state;
}

export function __resetLicenseGateCacheForTests(): void {
  cache = null;
}

export async function initLicenseGate(
  options: LicenseGateOptions = {},
): Promise<LicenseGateState | null> {
  if (!process.env.INSTALLATION_ID) {
    return null;
  }
  try {
    const state = await getLicenseGateState(options);
    if (state.status === 'invalid' || state.status === 'unconfigured') {
      console.error(
        JSON.stringify({
          level: 'CRITICAL',
          event: 'license_gate_init',
          status: state.status,
          mode: state.mode,
          reason: state.reason ?? null,
          installation_id: process.env.INSTALLATION_ID,
        }),
      );
    } else {
      console.log(
        JSON.stringify({
          event: 'license_gate_init',
          status: state.status,
          mode: state.mode,
          installation_id: process.env.INSTALLATION_ID,
        }),
      );
    }
    return state;
  } catch (err) {
    console.error(
      JSON.stringify({
        level: 'CRITICAL',
        event: 'license_gate_init',
        status: 'invalid',
        reason: err instanceof Error ? err.message : 'unknown',
        installation_id: process.env.INSTALLATION_ID,
      }),
    );
    return null;
  }
}
