import { beforeEach, describe, expect, it, vi } from 'vitest';

let licenseRows: Array<Record<string, unknown>> = [];
let selectError: { message: string } | null = null;

vi.mock('@/lib/flows/admin-client', () => ({
  supabaseAdmin: () => ({
    from: (table: string) => {
      const builder: Record<string, unknown> = {};
      const chain = () => builder;
      for (const method of ['select', 'eq']) builder[method] = vi.fn(chain);
      builder.then = (resolve: (value: unknown) => unknown) =>
        resolve(
          table === 'stack_licenses'
            ? { data: licenseRows, error: selectError }
            : { data: null, error: null },
        );
      return builder;
    },
  }),
}));

import {
  assertCanProvision,
  ProvisioningError,
  requireResellerLicense,
} from './provisioning';

const RESELLER_ID = '11111111-1111-4111-8111-111111111111';
const DAY_MS = 86_400_000;

function row(overrides: Record<string, unknown>): Record<string, unknown> {
  return {
    id: 'lic-1',
    status: 'active',
    valid_until: new Date(Date.now() + DAY_MS).toISOString(),
    grace_period_days: 0,
    ...overrides,
  };
}

describe('requireResellerLicense', () => {
  beforeEach(() => {
    licenseRows = [];
    selectError = null;
  });

  it('returns the active license that is still within its term', async () => {
    licenseRows = [row({ id: 'lic-active' })];

    const result = await requireResellerLicense(RESELLER_ID);
    expect(result).toEqual({ ok: true, activeLicenseId: 'lic-active' });
  });

  it('returns the active license while it is inside the grace window', async () => {
    licenseRows = [
      row({ id: 'lic-grace', valid_until: new Date(Date.now() - DAY_MS).toISOString(), grace_period_days: 3 }),
    ];

    const result = await requireResellerLicense(RESELLER_ID);
    expect(result).toEqual({ ok: true, activeLicenseId: 'lic-grace' });
  });

  it('reports LICENSE_REVOKED when every license was revoked', async () => {
    licenseRows = [
      row({ id: 'lic-a', status: 'revoked' }),
      row({ id: 'lic-b', status: 'revoked' }),
    ];

    const result = await requireResellerLicense(RESELLER_ID);
    expect(result).toEqual({ ok: false, code: 'LICENSE_REVOKED' });
  });

  it('reports LICENSE_REQUIRED when the reseller has no licenses', async () => {
    const result = await requireResellerLicense(RESELLER_ID);
    expect(result).toEqual({ ok: false, code: 'LICENSE_REQUIRED' });
  });

  it('reports LICENSE_REQUIRED when the only license is past its grace window', async () => {
    licenseRows = [
      row({
        id: 'lic-expired',
        valid_until: new Date(Date.now() - 10 * DAY_MS).toISOString(),
        grace_period_days: 1,
      }),
    ];

    const result = await requireResellerLicense(RESELLER_ID);
    expect(result).toEqual({ ok: false, code: 'LICENSE_REQUIRED' });
  });

  it('fails closed when the lookup errors', async () => {
    licenseRows = [row({ id: 'lic-active' })];
    selectError = { message: 'boom' };

    const result = await requireResellerLicense(RESELLER_ID);
    expect(result).toEqual({ ok: false, code: 'LICENSE_REQUIRED' });
  });

  it('fails closed for an empty reseller id', async () => {
    const result = await requireResellerLicense('');
    expect(result).toEqual({ ok: false, code: 'LICENSE_REQUIRED' });
  });
});

describe('assertCanProvision', () => {
  beforeEach(() => {
    licenseRows = [];
    selectError = null;
  });

  it('resolves with the active license id', async () => {
    licenseRows = [row({ id: 'lic-active' })];

    await expect(assertCanProvision(RESELLER_ID)).resolves.toEqual({
      activeLicenseId: 'lic-active',
    });
  });

  it('throws a typed error when no license exists', async () => {
    const error = await assertCanProvision(RESELLER_ID).catch((err: unknown) => err);
    expect(error).toBeInstanceOf(ProvisioningError);
    const provisioningError = error as ProvisioningError;
    expect(provisioningError.code).toBe('LICENSE_REQUIRED');
    expect(provisioningError.status).toBe(403);
    expect(provisioningError.name).toBe('ProvisioningError');
  });

  it('throws a typed error when every license was revoked', async () => {
    licenseRows = [row({ status: 'revoked' })];

    const error = await assertCanProvision(RESELLER_ID).catch((err: unknown) => err);
    expect(error).toBeInstanceOf(ProvisioningError);
    expect((error as ProvisioningError).code).toBe('LICENSE_REVOKED');
  });
});
