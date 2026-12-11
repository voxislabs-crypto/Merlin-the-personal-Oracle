import { NextResponse } from 'next/server';
import { normalizeBirthTimeFromCoordinates } from '@/lib/astrology/birth-timezone.server';
import { calculateBirthChart } from '@/lib/engine';
import { calculateBirthChart as calculateBirthChartFallback } from '@/lib/engine-fallback';
import { chartSourceOf } from '@/lib/chart-provenance';
import { BirthChartData } from '@/types/astrology';
import { validateFeatureAccess } from '@/lib/subscription-validation';
import { resolveForecastTargetDate } from '@/lib/datetime/local-calendar';
import { enrichDailyForecast } from '@/lib/astrology/enrich-daily-forecast';

export async function POST(request: Request) {
  console.log('Received request for daily forecast');
  
  // Check subscription tier
  const hasAccess = await validateFeatureAccess('canAccessForecast');
  if (!hasAccess) {
    return NextResponse.json(
      {
        success: false,
        error: 'Daily Forecasts are not available on the free tier',
        code: 'FEATURE_NOT_AVAILABLE',
      },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const { birthDate, birthTime, lat, lon, clientDate, mbtiType, userId } = body;
    
    if (!birthDate || !birthTime) {
      return NextResponse.json(
        { success: false, error: 'Missing birth date or time' },
        { status: 400 }
      );
    }

        const { utcBirthDate, utcBirthTime, appliedOffsetHours, timeZone } = normalizeBirthTimeFromCoordinates(birthDate, birthTime, lat == null || String(lat).trim() === '' ? Number.NaN : Number(lat), lon == null || String(lon).trim() === '' ? Number.NaN : Number(lon));

    // Calculate natal birth chart
    let natalChart: BirthChartData;
    try {
      natalChart = calculateBirthChart(utcBirthDate, utcBirthTime, lat || 0, lon || 0) as BirthChartData;
    } catch (error) {
      natalChart = calculateBirthChartFallback(utcBirthDate, utcBirthTime, lat || 0, lon || 0) as BirthChartData;
      console.warn('[Forecast] Swiss failed, using fallback:', error);
    }
    const source = chartSourceOf(natalChart);

    // Generate day's forecast for the *client's* local calendar date (not server UTC)
    const forecastDate = resolveForecastTargetDate(
      typeof clientDate === 'string' ? clientDate : undefined,
    );
    const safeForecast = {
      ...(await enrichDailyForecast({
        natalChart,
        forecastDate,
        birthDate,
        birthTime,
        lat,
        lon,
        mbtiType,
        userId: typeof userId === 'string' ? userId : undefined,
      })),
      timezoneOffsetHours: appliedOffsetHours,
        birthTimeZone: timeZone,
    };
    console.log('Successfully generated forecast');
    return NextResponse.json({
      success: true,
      source,
      data: safeForecast
    });
  } catch (error) {
    console.error('Error generating forecast:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json(
      { success: false, error: errorMessage },
      { status: error instanceof RangeError ? 400 : 500 }
    );
  }
}
