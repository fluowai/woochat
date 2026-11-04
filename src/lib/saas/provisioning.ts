import { supabaseAdmin } from '@/lib/flows/admin-client';

export type ProvisionDenyCode = 'LICENSE_REQUIRED' | 'LICENSE_REVOKED';

export type ProvisionLicenseCheck =
  | { ok: true; activeLicenseId: string }
  | { ok: false; code: ProvisionDenyCode };

interface StackLicenseRow {
  id: string;
  status: string;
  valid_until: string;
  grace_period_days: number;
}

const SECONDS_PER_DAY = 86_400;

export class ProvisioningError extends Error {
  readonly code: ProvisionDenyCode;
  readonly status = 403 as const;

  constructor(code: ProvisionDenyCode) {
    super(
      code === 'LICENSE_REVOKED'
        ? 'Licença de stack revogada para este reseller.'
        : 'Este reseller não possui licença de stack ativa.',
    );
    this.name = 'ProvisioningError';
    this.code = code;
  }
}

function isWithinTerm(row: StackLicenseRow, nowMs: number): boolean {
  const expiresMs = Date.parse(row.valid_until);
  if (Number.isNaN(expiresMs)) return false;
  return nowMs <= expiresMs + Math.max(0, row.grace_period_days) * SECONDS_PER_DAY * 1000;
}

export async function requireResellerLicense(
  resellerId: string,
): Promise<ProvisionLicenseCheck> {
  if (!resellerId) return { ok: false, code: 'LICENSE_REQUIRED' };

  const { data, error } = await supabaseAdmin()
    .from('stack_licenses')
    .select('id, status, valid_until, grace_period_days')
    .eq('reseller_id', resellerId);

  if (error) {
    console.error('[provisioning] stack_licenses lookup error:', error);
    return { ok: false, code: 'LICENSE_REQUIRED' };
  }

  const rows = (data ?? []) as StackLicenseRow[];
  const nowMs = Date.now();

  const active = rows.find(
    (row) => row.status === 'active' && isWithinTerm(row, nowMs),
  );
  if (active) {
    return { ok: true, activeLicenseId: active.id };
  }

  if (rows.length > 0 && rows.every((row) => row.status === 'revoked')) {
    return { ok: false, code: 'LICENSE_REVOKED' };
  }

  return { ok: false, code: 'LICENSE_REQUIRED' };
}

export async function assertCanProvision(
  resellerId: string,
): Promise<{ activeLicenseId: string }> {
  const result = await requireResellerLicense(resellerId);
  if (!result.ok) {
    throw new ProvisioningError(result.code);
  }
  return { activeLicenseId: result.activeLicenseId };
}
