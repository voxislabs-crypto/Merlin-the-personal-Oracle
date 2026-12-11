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
