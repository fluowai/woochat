import { describe, it, expect } from 'vitest';
import { hasTimeConflict } from './booking';

describe('Calendar Booking Conflict Detection', () => {
  const existing = [
    {
      scheduled_start: '2026-11-15T14:00:00.000Z',
      scheduled_end: '2026-11-15T14:30:00.000Z',
    },
  ];

  it('detects overlapping meeting interval', () => {
    expect(
      hasTimeConflict(
        existing,
        new Date('2026-11-15T14:15:00.000Z'),
        new Date('2026-11-15T14:45:00.000Z')
      )
    ).toBe(true);
  });

  it('allows adjacent non-overlapping slot immediately after', () => {
    expect(
      hasTimeConflict(
        existing,
        new Date('2026-11-15T14:30:00.000Z'),
        new Date('2026-11-15T15:00:00.000Z')
      )
    ).toBe(false);
  });
});
