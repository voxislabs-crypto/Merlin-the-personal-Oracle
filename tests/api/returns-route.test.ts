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
import { normalizeBirthTimeFromCoordinates } from '@/lib/astrology/birth-timezone.server';

describe('return birth-time normalization', () => {
  it('converts the supplied Norfolk birth time with the historical local offset', () => {
    expect(normalizeBirthTimeFromCoordinates('1983-08-14', '12:21', 36.8468, -76.2855)).toMatchObject({
      utcBirthDate: '1983-08-14',
      utcBirthTime: '16:21',
      timeZone: 'America/New_York',
      appliedOffsetHours: -4,
    });
  });

  it('rejects invalid birth timestamps and nonexistent local times', () => {
    expect(() => normalizeBirthTimeFromCoordinates('2026-02-30', '12:00', 36.8, -76.2)).toThrow(RangeError);
    expect(() => normalizeBirthTimeFromCoordinates('2026-02-28', '25:00', 36.8, -76.2)).toThrow(RangeError);
    expect(() => normalizeBirthTimeFromCoordinates('2026-03-08', '02:30', 36.8, -76.2)).toThrow(/does not exist/);
  });
});

describe('/api/returns POST', () => {
  it('returns separate evidence-backed Solar and Lunar Return syntheses and the resolved birthplace zone', async () => {
    const request = {
      json: async () => ({
        birthDate: '1983-08-14',
        birthTime: '12:21',
        lat: 36.8468,
        lon: -76.2855,
        clientDate: '2026-12-11',
        clientNow: '2026-12-11T18:00:00.000Z',
      }),
    } as unknown as Request;

    const response = await POST(request);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.data?.birthTimeZone).toBe('America/New_York');
    expect(body.data?.solarSynthesis?.kind).toBe('solar-return');
    expect(body.data?.lunarSynthesis?.kind).toBe('lunar-return');
    expect(body.data?.solarSynthesis?.claims?.length).toBeGreaterThan(0);
    expect(body.data?.lunarSynthesis?.claims?.length).toBeGreaterThan(0);
    expect(body.data?.solarSynthesis?.claims).not.toBe(body.data?.lunarSynthesis?.claims);
    expect(body.data?.solarSynthesis?.provenance?.calculationSource).toBe('swiss-real');
    expect(body.data?.lunarSynthesis?.provenance?.calculationSource).toBe('swiss-real');
  });
});
