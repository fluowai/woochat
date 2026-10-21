import { describe, expect, it } from 'vitest';

import {
  computeStackLicenseStatus,
  formatRelativeTime,
  normalizeLicenseStatus,
  relativeTime,
  shortJti,
} from './license-status';

const NOW = new Date('2026-06-15T12:00:00.000Z');

function iso(offsetMs: number): string {
  return new Date(NOW.getTime() + offsetMs).toISOString();
}

const DAY = 86_400_000;

describe('computeStackLicenseStatus', () => {
  it('reports active while the term has not ended', () => {
    expect(
      computeStackLicenseStatus(
        { status: 'active', valid_until: iso(60_000), grace_period_days: 0 },
        NOW,
      ),
    ).toBe('active');
  });

  it('keeps a revoked row revoked even with a future term', () => {
    expect(
      computeStackLicenseStatus(
        { status: 'revoked', valid_until: iso(DAY), grace_period_days: 10 },
        NOW,
      ),
    ).toBe('revoked');
  });

  it('reports expired for a terminal expired row', () => {
    expect(
      computeStackLicenseStatus(
        { status: 'expired', valid_until: iso(DAY), grace_period_days: 10 },
        NOW,
      ),
    ).toBe('expired');
  });

  it('enters grace once the term ended but the grace window holds', () => {
    expect(
      computeStackLicenseStatus(
        { status: 'active', valid_until: iso(-DAY), grace_period_days: 3 },
        NOW,
      ),
    ).toBe('grace');
  });

  it('expires exactly after valid_until plus the grace window', () => {
    const row = { status: 'active', valid_until: iso(-DAY), grace_period_days: 3 };
    expect(computeStackLicenseStatus(row, new Date(NOW.getTime() + 2 * DAY))).toBe(
      'grace',
    );
    expect(
      computeStackLicenseStatus(row, new Date(NOW.getTime() + 3 * DAY + 1)),
    ).toBe('expired');
  });

  it('treats a negative grace window as zero', () => {
    expect(
      computeStackLicenseStatus(
        { status: 'active', valid_until: iso(-1), grace_period_days: -5 },
        NOW,
      ),
    ).toBe('expired');
  });

  it('marks an unparsable valid_until as invalid', () => {
    expect(
      computeStackLicenseStatus(
        { status: 'active', valid_until: 'not-a-date', grace_period_days: 0 },
        NOW,
      ),
    ).toBe('invalid');
  });
});

describe('normalizeLicenseStatus', () => {
  it.each([
    ['active', 'active'],
    ['valid', 'active'],
    ['grace', 'grace'],
    ['expired', 'expired'],
    ['revoked', 'revoked'],
    ['something-new', 'invalid'],
    [undefined, 'invalid'],
    [null, 'invalid'],
  ])('%s maps to %s', (input, expected) => {
    expect(normalizeLicenseStatus(input)).toBe(expected);
  });
});

describe('shortJti', () => {
  it('shortens a uuid to its first 8 characters', () => {
    expect(shortJti('123e4567-e89b-12d3-a456-426614174000')).toBe('123e4567…');
  });

  it('keeps short values untouched', () => {
    expect(shortJti('abc-123')).toBe('abc-123');
  });

  it('trims and collapses blank values', () => {
    expect(shortJti('   ')).toBe('');
  });
});

describe('relativeTime', () => {
  it('counts seconds for anything under a minute', () => {
    expect(relativeTime(iso(-5_000), NOW)).toEqual({
      kind: 'unit',
      unit: 's',
      value: 5,
    });
  });

  it('never reports zero seconds for a future timestamp', () => {
    expect(relativeTime(iso(60_000), NOW)).toEqual({
      kind: 'unit',
      unit: 's',
      value: 1,
    });
  });

  it('rolls up to minutes, hours and days at each boundary', () => {
    expect(relativeTime(iso(-60_000), NOW)).toEqual({ kind: 'unit', unit: 'm', value: 1 });
    expect(relativeTime(iso(-3_599_000), NOW)).toEqual({
      kind: 'unit',
      unit: 'm',
      value: 59,
    });
    expect(relativeTime(iso(-3_600_000), NOW)).toEqual({ kind: 'unit', unit: 'h', value: 1 });
    expect(relativeTime(iso(-86_399_000), NOW)).toEqual({
      kind: 'unit',
      unit: 'h',
      value: 23,
    });
    expect(relativeTime(iso(-DAY), NOW)).toEqual({ kind: 'unit', unit: 'd', value: 1 });
    expect(relativeTime(iso(-29 * DAY), NOW)).toEqual({
      kind: 'unit',
      unit: 'd',
      value: 29,
    });
  });

  it('falls back to a concrete date beyond the 30-day window', () => {
    const result = relativeTime(iso(-31 * DAY), NOW);
    expect(result.kind).toBe('date');
  });

  it('reports never for missing or unparsable values', () => {
    expect(relativeTime(null, NOW)).toEqual({ kind: 'never' });
    expect(relativeTime(undefined, NOW)).toEqual({ kind: 'never' });
    expect(relativeTime('nonsense', NOW)).toEqual({ kind: 'never' });
  });
});

describe('formatRelativeTime', () => {
  it('delegates unit buckets to the caller translator', () => {
    const seen: string[] = [];
    const out = formatRelativeTime(
      iso(-120_000),
      NOW,
      ({ unit, value }) => {
        const label = `${unit}:${value}`;
        seen.push(label);
        return label;
      },
      'never',
    );
    expect(out).toBe('m:2');
    expect(seen).toEqual(['m:2']);
  });

  it('uses the fallback when there is nothing to format', () => {
    expect(
      formatRelativeTime(null, NOW, () => 'unused', 'no heartbeat'),
    ).toBe('no heartbeat');
  });

  it('renders a localized date outside the relative window', () => {
    const out = formatRelativeTime(
      iso(-60 * DAY),
      NOW,
      () => 'unused',
      'no heartbeat',
    );
    expect(out).not.toBe('unused');
    expect(out).toContain('2026');
  });
});
