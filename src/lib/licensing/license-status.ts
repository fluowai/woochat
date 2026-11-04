const SECONDS_PER_DAY = 86_400;
const MS_PER_MINUTE = 60_000;
const MS_PER_HOUR = 3_600_000;
const MS_PER_DAY = SECONDS_PER_DAY * 1000;
const RELATIVE_WINDOW_MS = 30 * MS_PER_DAY;

export type LicenseDisplayStatus = 'active' | 'grace' | 'expired' | 'revoked' | 'invalid';

export interface StackLicenseSnapshot {
  status: string;
  valid_until: string;
  grace_period_days: number;
}

export function computeStackLicenseStatus(
  row: StackLicenseSnapshot,
  now: Date,
): LicenseDisplayStatus {
  if (row.status === 'revoked') return 'revoked';
  if (row.status === 'expired') return 'expired';

  const expiresAt = Date.parse(row.valid_until);
  if (Number.isNaN(expiresAt)) return 'invalid';

  const nowMs = now.getTime();
  if (nowMs <= expiresAt) return 'active';

  const graceMs = Math.max(0, row.grace_period_days) * MS_PER_DAY;
  if (nowMs <= expiresAt + graceMs) return 'grace';

  return 'expired';
}

export function normalizeLicenseStatus(
  value: string | null | undefined,
): LicenseDisplayStatus {
  if (value === 'active' || value === 'valid') return 'active';
  if (value === 'grace') return 'grace';
  if (value === 'expired') return 'expired';
  if (value === 'revoked') return 'revoked';
  return 'invalid';
}

export function shortJti(jti: string): string {
  const value = jti.trim();
  if (!value) return '';
  if (value.length <= 12) return value;
  return `${value.slice(0, 8)}…`;
}

export type RelativeTimeUnit = 's' | 'm' | 'h' | 'd';

export type RelativeTime =
  | { kind: 'unit'; unit: RelativeTimeUnit; value: number }
  | { kind: 'date'; date: Date }
  | { kind: 'never' };

export function relativeTime(
  iso: string | null | undefined,
  now: Date,
): RelativeTime {
  if (!iso) return { kind: 'never' };

  const then = Date.parse(iso);
  if (Number.isNaN(then)) return { kind: 'never' };

  const diffMs = now.getTime() - then;
  if (diffMs >= RELATIVE_WINDOW_MS) return { kind: 'date', date: new Date(then) };
  if (diffMs < MS_PER_MINUTE) {
    return { kind: 'unit', unit: 's', value: Math.max(1, Math.round(diffMs / 1000)) };
  }
  if (diffMs < MS_PER_HOUR) {
    return { kind: 'unit', unit: 'm', value: Math.floor(diffMs / MS_PER_MINUTE) };
  }
  if (diffMs < MS_PER_DAY) {
    return { kind: 'unit', unit: 'h', value: Math.floor(diffMs / MS_PER_HOUR) };
  }
  return { kind: 'unit', unit: 'd', value: Math.floor(diffMs / MS_PER_DAY) };
}

export function formatRelativeTime(
  iso: string | null | undefined,
  now: Date,
  format: (parts: { unit: RelativeTimeUnit; value: number }) => string,
  fallback: string,
): string {
  const relative = relativeTime(iso, now);
  if (relative.kind === 'never') return fallback;
  if (relative.kind === 'date') {
    return relative.date.toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }
  return format({ unit: relative.unit, value: relative.value });
}
