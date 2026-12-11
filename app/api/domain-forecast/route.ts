import { NextResponse } from 'next/server';
import { normalizeBirthTimeFromCoordinates } from '@/lib/astrology/birth-timezone.server';

import { calculateBirthChart } from '@/lib/engine';
import { calculateBirthChart as calculateBirthChartFallback } from '@/lib/engine-fallback';
import { chartSourceOf } from '@/lib/chart-provenance';
import { buildPredictiveTransitBundle } from '@/lib/astrology/predictive-transits';
import { buildExplainabilityPacket, toTransitDrivers } from '@/lib/astrology/pressure-engine';
import { applyPlanetResonanceWeights, getResonanceWeightsProfile } from '@/lib/astrology/resonance-weights';
import type { BirthChartData, DomainScore } from '@/types/astrology';
import { validateFeatureAccess } from '@/lib/subscription-validation';
import { computeDaySkyPressure } from '@/lib/atmosphere/global-pressure';
import { addCalendarDays, calendarDateToLocalNoon, resolveForecastTargetDate } from '@/lib/datetime/local-calendar';

function buildDailyDomainSeries(days: number, baseline: DomainScore[], startDate: string) {
  return Array.from({ length: days }).map((_, idx) => ({
    date: addCalendarDays(startDate, idx),
    domains: baseline,
  }));
}

export async function POST(request: Request) {
  const hasAccess = await validateFeatureAccess('canAccessTransits');
  if (!hasAccess) {
    return NextResponse.json(
      {
        success: false,
        error: 'Domain forecast is not available on the free tier',
        code: 'FEATURE_NOT_AVAILABLE',
      },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const { birthDate, birthTime, lat, lon, mbtiType, userId, windowDays = 7, clientDate } = body;

    if (!birthDate || !birthTime) {
      return NextResponse.json({ success: false, error: 'Missing birth date or time' }, { status: 400 });
    }

    const { utcBirthDate, utcBirthTime, appliedOffsetHours, timeZone } = normalizeBirthTimeFromCoordinates(birthDate, birthTime, lat == null || String(lat).trim() === '' ? Number.NaN : Number(lat), lon == null || String(lon).trim() === '' ? Number.NaN : Number(lon));

    let natalChart: BirthChartData;

    try {
      natalChart = calculateBirthChart(utcBirthDate, utcBirthTime, lat || 0, lon || 0) as BirthChartData;
    } catch (error) {
      natalChart = calculateBirthChartFallback(utcBirthDate, utcBirthTime, lat || 0, lon || 0) as BirthChartData;
      console.warn('[DomainForecast] Swiss failed, using fallback:', error);
    }
    const source = chartSourceOf(natalChart);

    const targetDate = resolveForecastTargetDate(
      typeof clientDate === 'string' ? clientDate : undefined,
    );
    const predictive = await buildPredictiveTransitBundle({
      natalPlanets: natalChart.positions || [],
      birthDate,
      mbtiType,
      userId,
      windowDays,
      now: calendarDateToLocalNoon(targetDate),
    });

    const resonance = userId
      ? await getResonanceWeightsProfile(userId)
      : {
          multipliers: {},
          planetBreakdown: {},
          history: [],
          summary: { feedbackCount: 0 },
        };

    const weightedEvents = applyPlanetResonanceWeights(predictive.events, resonance.multipliers);
    const sortedEvents = [...weightedEvents].sort((a, b) => b.scores.intensity - a.scores.intensity);
    const dayPressure = computeDaySkyPressure(sortedEvents, targetDate);

    const globalPressure = dayPressure.pressure ?? 0;
    const confidence = dayPressure.confidence ?? 0;

    const explainability = buildExplainabilityPacket({
      windowStartIso: new Date().toISOString(),
      windowEndIso: new Date(Date.now() + windowDays * 24 * 60 * 60 * 1000).toISOString(),
      globalPressure,
      confidence,
      topDrivers: toTransitDrivers(sortedEvents),
    });

    return NextResponse.json({
      success: true,
      source,
      data: {
        timezoneOffsetHours: appliedOffsetHours,
        birthTimeZone: timeZone,
        generatedAt: new Date().toISOString(),
        windowDays,
        domains: explainability.domainScores,
        daily: buildDailyDomainSeries(
          windowDays,
          explainability.domainScores,
          targetDate,
        ),
      },
    });
  } catch (error) {
    console.error('Error generating domain forecast:', error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ success: false, error: message }, { status: error instanceof RangeError ? 400 : 500 });
  }
}
