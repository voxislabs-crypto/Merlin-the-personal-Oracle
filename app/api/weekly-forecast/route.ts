import { NextResponse } from 'next/server';
import { calculateBirthChart } from '@/lib/engine';
import { calculateBirthChart as calculateBirthChartFallback } from '@/lib/engine-fallback';
import { chartSourceOf } from '@/lib/chart-provenance';
import { getWeeklyWhispers } from '@/lib/astrology/weekly-whisper';
import { normalizeBirthTimeFromCoordinates } from '@/lib/astrology/birth-timezone.server';
import { BirthChartData } from '@/types/astrology';
import { validateFeatureAccess } from '@/lib/subscription-validation';

export async function POST(request: Request) {
  console.log('[Weekly] Received request for weekly forecast');

  const hasAccess = await validateFeatureAccess('canAccessWeeklyForecast');
  if (!hasAccess) {
    return NextResponse.json(
      {
        success: false,
        error: 'Weekly Whispers are not available on the free tier',
        code: 'FEATURE_NOT_AVAILABLE',
      },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const { birthDate, birthTime, lat, lon, clientDate } = body;

    if (
      !birthDate ||
      !birthTime ||
      lat == null ||
      lon == null ||
      !Number.isFinite(Number(lat)) ||
      !Number.isFinite(Number(lon))
    ) {
      return NextResponse.json(
        { success: false, error: 'Missing or invalid birth date, time, or coordinates' },
        { status: 400 }
      );
    }

    let normalizedBirth: ReturnType<typeof normalizeBirthTimeFromCoordinates>;
    try {
      normalizedBirth = normalizeBirthTimeFromCoordinates(
        birthDate,
        birthTime,
        Number(lat),
        Number(lon)
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Invalid birthplace date/time.';
      return NextResponse.json({ success: false, error: message }, { status: 400 });
    }

    const { utcBirthDate, utcBirthTime, timeZone, appliedOffsetHours } = normalizedBirth;
    let natalChart: BirthChartData;
    try {
      natalChart = calculateBirthChart(
        utcBirthDate,
        utcBirthTime,
        Number(lat),
        Number(lon),
        { includePatterns: false, includeTransits: false }
      ) as BirthChartData;
      console.log('[Weekly] Using Swiss Ephemeris engine');
    } catch (swephError) {
      console.log('[Weekly] Swiss Ephemeris failed, using fallback:', swephError);
      natalChart = calculateBirthChartFallback(
        utcBirthDate,
        utcBirthTime,
        Number(lat),
        Number(lon)
      ) as BirthChartData;
    }

    const source = chartSourceOf(natalChart);
    const weeklyForecast = getWeeklyWhispers(natalChart, {
      clientDate: typeof clientDate === 'string' ? clientDate : undefined,
    });

    console.log('[Weekly] Successfully generated weekly forecast');
    return NextResponse.json({
      success: true,
      source,
      data: {
        ...weeklyForecast,
        birthTimeZone: timeZone,
        timezoneOffsetHours: appliedOffsetHours,
      },
    });
  } catch (error) {
    console.error('[Weekly] Error generating forecast:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json(
      { success: false, error: errorMessage },
      { status: error instanceof RangeError ? 400 : 500 }
    );
  }
}
