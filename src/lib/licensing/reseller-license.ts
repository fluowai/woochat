import { supabaseAdmin } from '@/lib/flows/admin-client';

export type ResellerLicenseDenyCode = 'LICENSE_REQUIRED' | 'LICENSE_REVOKED';

export type ResellerLicenseCheck =
  | { ok: true; licenseId: string }
  | { ok: false; code: ResellerLicenseDenyCode };

export interface ResellerLicenseOptions {
  now?: Date;
}

interface StackLicenseRow {
  id: string;
  jti: string;
  status: string;
  valid_until: string;
  grace_period_days: number;
}

interface Evaluation {
  result: ResellerLicenseCheck;
  cacheable: boolean;
}

const CACHE_TTL_MS = 5 * 60_000;
const SECONDS_PER_DAY = 86_400;

let cache = new Map<string, { value: ResellerLicenseCheck; cachedAt: number }>();

export function __resetResellerLicenseCacheForTests(): void {
  cache = new Map();
}

async function loadDeniedJtis(
  resellerId: string,
): Promise<ReadonlySet<string> | null> {
  const { data, error } = await supabaseAdmin()
    .from('license_denials')
    .select('jti');
  if (error) {
    console.error(
      JSON.stringify({
        event: 'reseller_license_error',
        reseller_id: resellerId,
        source: 'license_denials',
        reason: error.message,
      }),
    );
    return null;
  }
  const rows = (data ?? []) as { jti: string }[];
  return new Set(rows.map((row) => row.jti));
}

async function evaluateLicense(
  resellerId: string,
  now: Date,
): Promise<Evaluation> {
  const { data, error } = await supabaseAdmin()
    .from('stack_licenses')
    .select('id, jti, status, valid_until, grace_period_days')
    .eq('reseller_id', resellerId);
  if (error) {
    console.error(
      JSON.stringify({
        event: 'reseller_license_error',
        reseller_id: resellerId,
        source: 'stack_licenses',
        reason: error.message,
      }),
    );
    return { result: { ok: false, code: 'LICENSE_REQUIRED' }, cacheable: false };
  }

  const denied = await loadDeniedJtis(resellerId);
  if (denied === null) {
    return { result: { ok: false, code: 'LICENSE_REQUIRED' }, cacheable: false };
  }

  const rows = (data ?? []) as StackLicenseRow[];
  const nowMs = now.getTime();
  const withinTerm = (row: StackLicenseRow): boolean => {
    const expiresMs = Date.parse(row.valid_until);
    if (Number.isNaN(expiresMs)) {
      return false;
    }
    return (
      nowMs <=
      expiresMs + Math.max(0, row.grace_period_days) * SECONDS_PER_DAY * 1000
    );
  };

  const active = rows.find(
    (row) => row.status === 'active' && !denied.has(row.jti) && withinTerm(row),
  );
  if (active) {
    return { result: { ok: true, licenseId: active.id }, cacheable: true };
  }

  if (
    rows.length > 0 &&
    rows.every((row) => row.status === 'revoked' || denied.has(row.jti))
  ) {
    return { result: { ok: false, code: 'LICENSE_REVOKED' }, cacheable: true };
  }

  return { result: { ok: false, code: 'LICENSE_REQUIRED' }, cacheable: true };
}

export async function isResellerLicensed(
  resellerId: string,
  options: ResellerLicenseOptions = {},
): Promise<ResellerLicenseCheck> {
  if (!resellerId) {
    return { ok: false, code: 'LICENSE_REQUIRED' };
  }
  const useCache = !options.now;
  if (useCache) {
    const entry = cache.get(resellerId);
    if (entry && Date.now() - entry.cachedAt < CACHE_TTL_MS) {
      return entry.value;
    }
  }
  const evaluation = await evaluateLicense(resellerId, options.now ?? new Date());
  if (useCache && evaluation.cacheable) {
    cache.set(resellerId, { value: evaluation.result, cachedAt: Date.now() });
  }
  return evaluation.result;
}

export async function checkLicenseForRequest(
  resellerId: string,
): Promise<ResellerLicenseCheck> {
  return isResellerLicensed(resellerId);
}
