/** @jest-environment jsdom */

jest.mock('next/server', () => ({
  NextResponse: {
    json: (body: unknown, init?: { status?: number }) => ({
      status: init?.status ?? 200,
      json: async () => body,
    }),
  },
}));

jest.mock('@/lib/chart-quota', () => ({
  consumeChartQuota: jest.fn(async () => ({
    allowed: true, limit: 3, used: 1, remaining: 2,
  })),
  getChartQuotaStatus: jest.fn(async () => ({
    allowed: true, limit: 3, used: 1, remaining: 2,
  })),
  chartQuotaDeniedResponse: jest.fn(),
  natalFingerprintFromInput: jest.fn(() => 'kai-natal-fixture'),
}));

jest.mock('@/lib/chart-provenance', () => ({
  EphemerisUnavailableError: class EphemerisUnavailableError extends Error {},
  readChartCalculationSource: jest.fn(() => 'swiss-real'),
  chartSourceOf: jest.fn(() => 'swiss-real'),
}));

jest.mock('@/lib/engine', () => ({
  calculateBirthChart: jest.fn(() => ({
    jd: 2445561.18125,
    positions: [
      { name: 'Sun', longitude: 141, sign: 'Leo', degree: 21, minute: 0 },
      { name: 'Moon', longitude: 220, sign: 'Scorpio', degree: 10, minute: 0 },
    ],
    planets: [
      { name: 'Sun', longitude: 141, sign: 'Leo', degree: 21, minute: 0 },
      { name: 'Moon', longitude: 220, sign: 'Scorpio', degree: 10, minute: 0 },
    ],
    houses: [],
    aspects: [],
    birthData: {
      birthDate: '1983-08-14',
      birthTime: '16:21',
      coordinates: { lat: 36.8468, lon: -76.2855 },
    },
  })),
}));

jest.mock('@/lib/engine-fallback', () => ({
  calculateBirthChart: jest.fn(),
}));

jest.mock('@/lib/personality/fusion', () => ({
  getMBTIDual: jest.fn(() => ({
    hardware: { type: 'ENTJ' },
    firmware: { type: 'INFJ' },
    type: 'INFJ',
    confidence: 0.8,
  })),
}));

jest.mock('@/lib/subscription-validation', () => ({
  validateFeatureAccess: jest.fn(async () => true),
}));

jest.mock('@/lib/astrology/enrich-daily-forecast', () => ({
  enrichDailyForecast: jest.fn(async () => ({
    summary: 'Lifecycle integration fixture',
    advice: 'Use the verified chart inputs.',
  })),
}));

import { POST as calculateBirthChart } from '@/app/api/calculate-birth-chart/route';
import { POST as calculateForecast } from '@/app/api/forecast/route';
import { calculateBirthChart as swissCalculateBirthChart } from '@/lib/engine';
import { enrichDailyForecast } from '@/lib/astrology/enrich-daily-forecast';
import { readChartSession, writeChartSession } from '@/lib/dashboard/chart-session';

const birth = {
  birthDate: '1983-08-14',
  birthTime: '12:21',
  lat: 36.8468,
  lon: -76.2855,
};

function requestWith(body: Record<string, unknown>) {
  return { json: async () => body } as unknown as Request;
}

describe('birth provenance lifecycle integration', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    window.localStorage.clear();
  });

  it('preserves Kai\'s birthplace wall time, IANA zone, UTC instant, and coordinates from chart creation through saved session and forecast generation', async () => {
    const chartResponse = await calculateBirthChart(requestWith(birth));
    const chartBody = await chartResponse.json();

    expect(chartResponse.status).toBe(200);
    expect(chartBody.success).toBe(true);
    expect(chartBody.source).toBe('swiss-real');
    expect(swissCalculateBirthChart).toHaveBeenCalledWith(
      '1983-08-14',
      '16:21',
      36.8468,
      -76.2855,
      expect.any(Object),
    );

    const chart = chartBody.data;
    expect(chart.metadata).toMatchObject({
      inputBirthDate: '1983-08-14',
      inputBirthTime: '12:21',
      utcBirthDate: '1983-08-14',
      utcBirthTime: '16:21',
      birthTimeZone: 'America/New_York',
      timezoneOffsetHours: -4,
      calculationSource: 'swiss-real',
    });

    // Mirrors the dashboard's handleChartCalculated persistence contract.
    const savedBirth = {
      date: chart.metadata.inputBirthDate,
      time: chart.metadata.inputBirthTime,
      latitude: chart.birthData.coordinates.lat,
      longitude: chart.birthData.coordinates.lon,
      houseSystem: 'Placidus',
      zodiac: 'Tropical',
    };
    writeChartSession('kai-test-user', JSON.stringify(chart), JSON.stringify(savedBirth));

    const restored = readChartSession('kai-test-user');
    const restoredChart = JSON.parse(restored.chartRaw || '{}');
    const restoredBirth = JSON.parse(restored.birthRaw || '{}');

    expect(restoredChart.metadata).toMatchObject({
      inputBirthDate: '1983-08-14',
      inputBirthTime: '12:21',
      utcBirthDate: '1983-08-14',
      utcBirthTime: '16:21',
      birthTimeZone: 'America/New_York',
      timezoneOffsetHours: -4,
    });
    expect(restoredBirth).toEqual({
      date: '1983-08-14',
      time: '12:21',
      latitude: 36.8468,
      longitude: -76.2855,
      houseSystem: 'Placidus',
      zodiac: 'Tropical',
    });

    const forecastResponse = await calculateForecast(requestWith({
      birthDate: restoredBirth.date,
      birthTime: restoredBirth.time,
      lat: restoredBirth.latitude,
      lon: restoredBirth.longitude,
      clientDate: '2026-12-11',
    }));
    const forecastBody = await forecastResponse.json();

    expect(forecastResponse.status).toBe(200);
    expect(forecastBody.success).toBe(true);
    expect(forecastBody.data).toMatchObject({
      birthTimeZone: 'America/New_York',
      timezoneOffsetHours: -4,
      summary: 'Lifecycle integration fixture',
    });
    expect(enrichDailyForecast).toHaveBeenCalledWith(expect.objectContaining({
      birthDate: '1983-08-14',
      birthTime: '12:21',
      lat: 36.8468,
      lon: -76.2855,
    }));
  });
});
