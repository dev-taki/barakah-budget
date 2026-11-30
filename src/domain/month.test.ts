import { describe, expect, it } from 'vitest';
import { localDate, monthKey } from './month';

describe('monthKey', () => {
  it('stays in November before Dhaka midnight', () => {
    expect(monthKey(new Date('2026-11-30T17:30:00Z'), 'Asia/Dhaka')).toBe('2026-11-01');
  });
  it('rolls to December after Dhaka midnight', () => {
    expect(monthKey(new Date('2026-11-30T18:30:00Z'), 'Asia/Dhaka')).toBe('2026-12-01');
  });
  it('uses the given zone, not the host zone', () => {
    expect(monthKey(new Date('2026-11-30T18:30:00Z'), 'UTC')).toBe('2026-11-01');
  });
});

describe('localDate', () => {
  it('returns the local calendar date', () => {
    expect(localDate(new Date('2026-11-30T18:30:00Z'), 'Asia/Dhaka')).toBe('2026-12-01');
    expect(localDate(new Date('2026-11-30T17:30:00Z'), 'Asia/Dhaka')).toBe('2026-11-30');
  });
});
