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
  getUserTier: jest.fn().mockResolvedValue('lifetime'),
  getTierFeatures: jest.fn().mockReturnValue({
    canAccessInterpretations: true,
  }),
}));

jest.mock('@/lib/user-context', () => ({
  getUserContextSnapshot: jest.fn().mockResolvedValue(null),
}));

import { POST } from '@/app/api/interpret/route';

describe('/api/interpret POST', () => {
  it('returns chart interpretation JSON for Norfolk sample chart', async () => {
    const request = {
      json: async () => ({
        birthDate: '1983-08-14',
        birthTime: '12:21',
        lat: 36.8468,
        lon: -76.2855,
        mode: 'traditional',
      }),
    } as unknown as Request;

    const response = await POST(request);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.data?.chartSummary).toEqual(expect.any(String));
    expect(body.data?.natalSynthesis?.method).toBe('deterministic-evidence-synthesis');
    expect(body.data?.natalSynthesis?.claims?.length).toBeGreaterThan(0);
    expect(body.data?.natalSynthesis?.claims?.every((claim: { evidenceIds: string[] }) => claim.evidenceIds.length > 0)).toBe(true);
    expect(body.data?.natalSynthesis?.claims?.some((claim: { id: string }) => claim.id === 'point:South Node')).toBe(true);
    expect(body.data?.natalSynthesis?.claims?.some((claim: { id: string }) => claim.id === 'point:Chiron')).toBe(true);
    expect(body.data?.planetInterpretations?.length).toBeGreaterThan(0);
  });

  it('rejects a nonexistent birthplace wall time with HTTP 400', async () => {
    const request = {
      json: async () => ({
        birthDate: '2026-03-08',
        birthTime: '02:30',
        lat: 36.8468,
        lon: -76.2855,
        mode: 'traditional',
      }),
    } as unknown as Request;

    const response = await POST(request);
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.success).toBe(false);
    expect(body.error).toMatch(/does not exist/i);
  });
});
