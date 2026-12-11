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

jest.mock('@/lib/engine', () => ({
  calculateBirthChart: jest.fn(() => ({ positions: [] })),
}));

jest.mock('@/lib/engine-fallback', () => ({
  calculateBirthChart: jest.fn(() => ({ positions: [] })),
}));

jest.mock('@/lib/chart-provenance', () => ({
  chartSourceOf: jest.fn(() => 'swiss-real'),
}));

jest.mock('@/lib/astrology/weekly-whisper', () => ({
  getWeeklyWhispers: jest.fn(() => ({ summary: 'weekly test' })),
}));

import { POST } from '@/app/api/weekly-forecast/route';
import { calculateBirthChart } from '@/lib/engine';
import { getWeeklyWhispers } from '@/lib/astrology/weekly-whisper';

function requestWith(body: Record<string, unknown>) {
  return { json: async () => body } as unknown as Request;
}

describe('/api/weekly-forecast birthplace timezone', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('normalizes historical birthplace wall time before calculating the chart', async () => {
    const response = await POST(requestWith({
      birthDate: '1983-08-14',
      birthTime: '12:21',
      lat: 36.8468,
      lon: -76.2855,
      clientDate: '2026-12-11',
    }));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(calculateBirthChart).toHaveBeenCalledWith(
      '1983-08-14',
      '16:21',
      36.8468,
      -76.2855,
      { includePatterns: false, includeTransits: false },
    );
    expect(getWeeklyWhispers).toHaveBeenCalled();
    expect(body.data.birthTimeZone).toBe('America/New_York');
    expect(body.data.timezoneOffsetHours).toBe(-4);
  });

  it('rejects a nonexistent local daylight-saving time', async () => {
    const response = await POST(requestWith({
      birthDate: '2026-03-08',
      birthTime: '02:30',
      lat: 36.8468,
      lon: -76.2855,
    }));
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.success).toBe(false);
    expect(body.error).toMatch(/does not exist/i);
    expect(calculateBirthChart).not.toHaveBeenCalled();
  });

  it('rejects missing birthplace coordinates instead of defaulting to zero', async () => {
    const response = await POST(requestWith({
      birthDate: '1983-08-14',
      birthTime: '12:21',
    }));
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.success).toBe(false);
    expect(calculateBirthChart).not.toHaveBeenCalled();
  });
});
