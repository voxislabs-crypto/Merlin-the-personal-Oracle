import { NextResponse } from 'next/server';

import { computeLunarReturnWeather } from '@/lib/astrology/lunar-return';
import { computeSolarReturnBriefing } from '@/lib/astrology/solar-return';
import { extractChartEvidence } from '@/lib/astrology/chart-evidence';
import { synthesizeReturnChart } from '@/lib/astrology/return-synthesis';
import { calculateBirthChart } from '@/lib/engine';
import { calculateBirthChart as calculateBirthChartFallback } from '@/lib/engine-fallback';
import { chartSourceOf } from '@/lib/chart-provenance';
import { validateFeatureAccess } from '@/lib/subscription-validation';
import { normalizeBirthTimeFromCoordinates } from '@/lib/astrology/birth-timezone.server';
import type { BirthChartData } from '@/types/astrology';

export async function POST(request: Request) {
  const hasAccess = await validateFeatureAccess('canAccessForecast');
  if (!hasAccess) {
    return NextResponse.json(
      {
        success: false,
        error: 'Return charts are not available on the free tier',
        code: 'FEATURE_NOT_AVAILABLE',
      },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const { birthDate, birthTime, lat, lon, clientDate, clientNow } = body;

    if (!birthDate || !birthTime || lat == null || lon == null || String(lat).trim() === '' || String(lon).trim() === '' || !Number.isFinite(Number(lat)) || !Number.isFinite(Number(lon))) {
      return NextResponse.json(
        { success: false, error: 'Missing or invalid birth date, time, or coordinates' },
        { status: 400 }
      );
    }

    let normalizedBirth;
    try {
      normalizedBirth = normalizeBirthTimeFromCoordinates(
        birthDate as string,
        birthTime as string,
        Number(lat),
        Number(lon),
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Invalid birthplace date/time.';
      return NextResponse.json({ success: false, error: message }, { status: 400 });
    }
    const { utcBirthDate, utcBirthTime, timeZone } = normalizedBirth;

    let natalChart: BirthChartData;
    try {
      natalChart = calculateBirthChart(
        utcBirthDate,
        utcBirthTime,
        Number(lat),
        Number(lon)
      ) as BirthChartData;
    } catch {
      natalChart = calculateBirthChartFallback(
        utcBirthDate,
        utcBirthTime,
        Number(lat),
        Number(lon)
      ) as BirthChartData;
    }
    const source = chartSourceOf(natalChart);

    const positions = natalChart.positions || natalChart.planets || [];
    const natalSun = positions.find((planet) => planet.name === 'Sun');
    const natalMoon = positions.find((planet) => planet.name === 'Moon');

    if (!natalSun || !natalMoon) {
      return NextResponse.json(
        { success: false, error: 'Natal Sun/Moon positions unavailable' },
        { status: 500 }
      );
    }

    const parsedClientNow = typeof clientNow === 'string' ? new Date(clientNow) : null;
    const referenceDate = parsedClientNow && Number.isFinite(parsedClientNow.getTime()) ? parsedClientNow : (
      typeof clientDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(clientDate)
        ? new Date(`${clientDate}T12:00:00Z`)
        : new Date());

    const solarReturn = computeSolarReturnBriefing({
      birthDate: birthDate as string,
      birthTime: utcBirthTime,
      lat: Number(lat),
      lon: Number(lon),
      natalSunLongitude: natalSun.longitude,
      ascendantSign: natalChart.ascendant?.sign || 'Unknown',
      referenceDate,
    });

    const lunarReturn = computeLunarReturnWeather({
      birthDate: birthDate as string,
      birthTime: utcBirthTime,
      lat: Number(lat),
      lon: Number(lon),
      natalMoonLongitude: natalMoon.longitude,
      referenceDate,
    });

    return NextResponse.json({
      success: true,
      source,
      data: {
        birthTimeZone: timeZone,
        timezoneOffsetHours: normalizedBirth.appliedOffsetHours,
        utcBirthDate,
        utcBirthTime,
        solarReturn,
        lunarReturn,
        solarSynthesis: solarReturn
          ? synthesizeReturnChart(
              extractChartEvidence(solarReturn.chart),
              'solar-return',
              solarReturn.returnDate,
              solarReturn.returnTime,
            )
          : null,
        lunarSynthesis: lunarReturn
          ? synthesizeReturnChart(
              extractChartEvidence(lunarReturn.chart),
              'lunar-return',
              lunarReturn.returnDate,
              lunarReturn.returnTime,
            )
          : null,
      },
    });
  } catch (error) {
    console.error('[Returns] Error generating return charts:', error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
