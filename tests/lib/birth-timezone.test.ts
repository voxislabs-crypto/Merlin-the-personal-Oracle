/** @jest-environment node */

import { normalizeBirthTimeFromCoordinates } from '@/lib/astrology/birth-timezone.server';

describe('birthplace timezone normalization', () => {
  it('converts the Norfolk birth fixture using Eastern Daylight Time in 1983', () => {
    expect(normalizeBirthTimeFromCoordinates('1983-08-14', '12:21', 36.8468, -76.2855)).toEqual({
      utcBirthDate: '1983-08-14',
      utcBirthTime: '16:21',
      timeZone: 'America/New_York',
      appliedOffsetHours: -4,
    });
  });

  it('does not use the current browser timezone when birthplace is Norfolk', () => {
    const result = normalizeBirthTimeFromCoordinates('1983-08-14', '12:21', 36.8468, -76.2855);
    expect(result.timeZone).toBe('America/New_York');
    expect(result.utcBirthTime).toBe('16:21');
  });

  it('uses historical standard time for Norfolk in winter', () => {
    const result = normalizeBirthTimeFromCoordinates('1983-01-14', '12:21', 36.8468, -76.2855);
    expect(result.utcBirthTime).toBe('17:21');
    expect(result.appliedOffsetHours).toBe(-5);
  });

  it('rejects nonexistent local times during a spring-forward gap', () => {
    expect(() => normalizeBirthTimeFromCoordinates('2026-03-08', '02:30', 36.8468, -76.2855))
      .toThrow(/does not exist/);
  });

  it('chooses the earlier occurrence for an ambiguous fall-back time', () => {
    const result = normalizeBirthTimeFromCoordinates('2026-11-01', '01:30', 36.8468, -76.2855);
    expect(result.utcBirthTime).toBe('05:30');
    expect(result.appliedOffsetHours).toBe(-4);
  });

  it('resolves Omaha independently of Norfolk', () => {
    const result = normalizeBirthTimeFromCoordinates('1983-08-14', '12:21', 41.2565, -95.9345);
    expect(result.timeZone).toBe('America/Chicago');
    expect(result.utcBirthTime).toBe('17:21');
  });

  it('rejects invalid dates, times, and coordinates', () => {
    expect(() => normalizeBirthTimeFromCoordinates('1983-02-30', '12:00', 36.8, -76.2)).toThrow(RangeError);
    expect(() => normalizeBirthTimeFromCoordinates('1983-08-14', '24:00', 36.8, -76.2)).toThrow(RangeError);
    expect(() => normalizeBirthTimeFromCoordinates('1983-08-14', '12:00', 91, -76.2)).toThrow(RangeError);
  });
});
