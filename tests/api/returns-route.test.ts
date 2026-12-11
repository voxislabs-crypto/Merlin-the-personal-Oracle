/** @jest-environment node */

jest.mock('next/server', () => ({
  NextResponse: {
    json: (body: unknown, init?: { status?: number }) => ({
      status: init?.status ?? 200,
      json: async () => body,
    }),
  },
}));

jest.mock('@/lib/subscription-validation', () => ({
  validateFeatureAccess: jest.fn().mockResolvedValue(true),
}));

import { POST } from '@/app/api/returns/route';
import { normalizeUtcBirth } from '@/lib/astrology/returns-utils';

describe('return birth-time normalization', () => {
  it('rejects invalid birth timestamps and impossible timezone offsets', () => {
    expect(() => normalizeUtcBirth('2026-02-30', '12:00', -6)).toThrow(RangeError);
    expect(() => normalizeUtcBirth('2026-02-28', '25:00', -6)).toThrow(RangeError);
    expect(() => normalizeUtcBirth('2026-02-28', '12:00', 15)).toThrow(RangeError);
  });

  it('converts local birth time to UTC and rolls across calendar boundaries', () => {
    expect(normalizeUtcBirth('2026-01-01', '00:30', -6)).toEqual({
      utcBirthDate: '2026-01-01',
      utcBirthTime: '06:30',
    });
    expect(normalizeUtcBirth('2026-01-01', '00:30', 10)).toEqual({
      utcBirthDate: '2025-12-31',
      utcBirthTime: '14:30',
    });
  });
});

describe('/api/returns POST', () => {
  it('returns separate evidence-backed Solar and Lunar Return syntheses', async () => {
    const request = {
      json: async () => ({
        birthDate: '1983-08-14',
        birthTime: '12:21',
        lat: 36.8468,
        lon: -76.2855,
        timezoneOffset: -6,
        clientDate: '2026-12-11',
        clientNow: '2026-12-11T18:00:00.000Z',
      }),
    } as unknown as Request;

    const response = await POST(request);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.data?.solarSynthesis?.kind).toBe('solar-return');
    expect(body.data?.lunarSynthesis?.kind).toBe('lunar-return');
    expect(body.data?.solarSynthesis?.claims?.length).toBeGreaterThan(0);
    expect(body.data?.lunarSynthesis?.claims?.length).toBeGreaterThan(0);
    expect(body.data?.solarSynthesis?.claims).not.toBe(body.data?.lunarSynthesis?.claims);
    expect(body.data?.solarSynthesis?.provenance?.calculationSource).toBe('swiss-real');
    expect(body.data?.lunarSynthesis?.provenance?.calculationSource).toBe('swiss-real');
  });
});
