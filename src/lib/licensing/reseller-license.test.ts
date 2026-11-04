import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  __resetResellerLicenseCacheForTests,
  checkLicenseForRequest,
  isResellerLicensed,
} from './reseller-license';

const db = vi.hoisted(() => {
  const state: {
    licenses: Array<Record<string, unknown>>;
    denied: string[];
    lookups: number;
    denyLookups: number;
    failLicenses: boolean;
    failDenials: boolean;
  } = {
    licenses: [],
    denied: [],
    lookups: 0,
    denyLookups: 0,
    failLicenses: false,
    failDenials: false,
  };

  const from = (table: string): unknown => {
    if (table === 'stack_licenses') {
      const builder: Record<string, unknown> = {
        select: () => builder,
        eq: async () => {
          state.lookups += 1;
          if (state.failLicenses) {
            return { data: null, error: { message: 'licenses down' } };
          }
          return {
            data: state.licenses.map((row) => ({ ...row })),
            error: null,
          };
        },
      };
      return builder;
    }
    return {
      select: async () => {
        state.denyLookups += 1;
        if (state.failDenials) {
          return { data: null, error: { message: 'denials down' } };
        }
        return { data: state.denied.map((jti) => ({ jti })), error: null };
      },
    };
  };

  return { state, from };
});

vi.mock('@/lib/flows/admin-client', () => ({
  supabaseAdmin: () => ({ from: db.from }),
}));

const RESELLER = 'res-11111111-2222-3333-4444-555555555555';

function activeLicense(overrides: Record<string, unknown> = {}) {
  return {
    id: 'lic-active',
    jti: 'jti-active',
    status: 'active',
    valid_until: '2026-12-31T00:00:00Z',
    grace_period_days: 0,
    ...overrides,
  };
}

beforeEach(() => {
  __resetResellerLicenseCacheForTests();
  db.state.licenses = [];
  db.state.denied = [];
  db.state.lookups = 0;
  db.state.denyLookups = 0;
  db.state.failLicenses = false;
  db.state.failDenials = false;
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('isResellerLicensed', () => {
  it('accepts a reseller with an active, non-denied, in-term license', async () => {
    db.state.licenses = [activeLicense()];

    const result = await isResellerLicensed(RESELLER, {
      now: new Date('2026-06-01T00:00:00Z'),
    });

    expect(result).toEqual({ ok: true, licenseId: 'lic-active' });
  });

  it('denies when every license is revoked', async () => {
    db.state.licenses = [
      activeLicense({ id: 'lic-1', status: 'revoked' }),
      activeLicense({ id: 'lic-2', status: 'revoked' }),
    ];

    const result = await isResellerLicensed(RESELLER, {
      now: new Date('2026-06-01T00:00:00Z'),
    });

    expect(result).toEqual({ ok: false, code: 'LICENSE_REVOKED' });
  });

  it('denies with LICENSE_REVOKED when the active license jti is denied', async () => {
    db.state.licenses = [activeLicense()];
    db.state.denied = ['jti-active'];

    const result = await isResellerLicensed(RESELLER, {
      now: new Date('2026-06-01T00:00:00Z'),
    });

    expect(result).toEqual({ ok: false, code: 'LICENSE_REVOKED' });
  });

  it('denies with LICENSE_REQUIRED when the license is expired past grace', async () => {
    db.state.licenses = [
      activeLicense({
        valid_until: '2026-01-01T00:00:00Z',
        grace_period_days: 0,
      }),
    ];

    const result = await isResellerLicensed(RESELLER, {
      now: new Date('2026-06-01T00:00:00Z'),
    });

    expect(result).toEqual({ ok: false, code: 'LICENSE_REQUIRED' });
  });

  it('accepts an expired license still inside the grace window', async () => {
    db.state.licenses = [
      activeLicense({
        valid_until: '2026-05-30T00:00:00Z',
        grace_period_days: 5,
      }),
    ];

    const result = await isResellerLicensed(RESELLER, {
      now: new Date('2026-06-01T00:00:00Z'),
    });

    expect(result).toEqual({ ok: true, licenseId: 'lic-active' });
  });

  it('fails closed without caching when the licenses query errors', async () => {
    db.state.failLicenses = true;

    const first = await checkLicenseForRequest(RESELLER);
    expect(first).toEqual({ ok: false, code: 'LICENSE_REQUIRED' });

    db.state.failLicenses = false;
    db.state.licenses = [activeLicense()];

    const second = await checkLicenseForRequest(RESELLER);
    expect(second).toEqual({ ok: true, licenseId: 'lic-active' });
  });

  it('fails closed when the deny list cannot be loaded', async () => {
    db.state.licenses = [activeLicense()];
    db.state.failDenials = true;

    const result = await checkLicenseForRequest(RESELLER);

    expect(result).toEqual({ ok: false, code: 'LICENSE_REQUIRED' });
    expect(console.error).toHaveBeenCalled();
  });

  it('rejects an empty reseller id', async () => {
    const result = await isResellerLicensed('', {
      now: new Date('2026-06-01T00:00:00Z'),
    });

    expect(result).toEqual({ ok: false, code: 'LICENSE_REQUIRED' });
    expect(db.state.lookups).toBe(0);
  });
});

describe('checkLicenseForRequest cache', () => {
  it('serves cached verdicts inside the 5 minute TTL and revalidates after', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-01T00:00:00Z'));
    db.state.licenses = [activeLicense()];

    const first = await checkLicenseForRequest(RESELLER);
    const second = await checkLicenseForRequest(RESELLER);

    expect(first).toEqual({ ok: true, licenseId: 'lic-active' });
    expect(second).toEqual(first);
    expect(db.state.lookups).toBe(1);

    vi.advanceTimersByTime(5 * 60_000 + 1);

    const third = await checkLicenseForRequest(RESELLER);
    expect(third).toEqual({ ok: true, licenseId: 'lic-active' });
    expect(db.state.lookups).toBe(2);
  });
});
