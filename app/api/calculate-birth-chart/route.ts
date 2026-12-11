
import { NextResponse } from 'next/server';
import { calculateBirthChart as calculateSwissBirthChart } from '@/lib/engine';
import { calculateBirthChart as calculateFallbackBirthChart } from '@/lib/engine-fallback';
import { EphemerisUnavailableError, readChartCalculationSource } from '@/lib/chart-provenance';
import { getMBTIDual } from '@/lib/personality/fusion';
import { normalizeBirthTimeFromCoordinates } from '@/lib/astrology/birth-timezone.server';
import {
  consumeChartQuota,
  getChartQuotaStatus,
  chartQuotaDeniedResponse,
  natalFingerprintFromInput,
} from '@/lib/chart-quota';

type ChartSource = 'swiss-real' | 'mock-fallback';


function tagSourceMetadata(
  chartData: any,
  source: ChartSource,
  timezoneOffsetHours: number | null,
  extras?: { inputBirthDate?: string; inputBirthTime?: string; utcBirthDate?: string; utcBirthTime?: string; timeZone?: string },
) {
  return {
    ...chartData,
    metadata: {
      ...(chartData?.metadata || {}),
      calculationSource: source,
      ephemeris: source === 'swiss-real' ? 'Swiss real' : 'Mock',
      timezoneOffsetHours,
      ...(extras?.inputBirthDate ? { inputBirthDate: extras.inputBirthDate } : {}),
      ...(extras?.inputBirthTime ? { inputBirthTime: extras.inputBirthTime } : {}),
      ...(extras?.utcBirthDate ? { utcBirthDate: extras.utcBirthDate } : {}),
      ...(extras?.utcBirthTime ? { utcBirthTime: extras.utcBirthTime } : {}),
      ...(extras?.timeZone ? { birthTimeZone: extras.timeZone } : {}),
    },
  };
}


export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { birthDate, birthTime, lat, lon, purpose } = body;
    const isLandingPreview = purpose === 'landing-preview';
    
    console.log('[API] Calculate birth chart request:', { birthDate, birthTime, lat, lon });
    
    if (!birthDate || !birthTime || lat == null || lon == null || String(lat).trim() === '' || String(lon).trim() === '' || !Number.isFinite(Number(lat)) || !Number.isFinite(Number(lon))) {
      console.error('[API] Missing required parameters:', { birthDate, birthTime, lat, lon });
      return NextResponse.json({ success: false, error: 'Missing required parameters' }, { status: 400 });
    }

    const { utcBirthDate, utcBirthTime, timeZone, appliedOffsetHours } = normalizeBirthTimeFromCoordinates(
      birthDate,
      birthTime,
      Number(lat),
      Number(lon)
    );

    // Unique-natal cap (anti household sharing). Same birth data is free.
    // Synastry partner charts are not a second household natal — don't consume a slot.
    // Landing preview is one anonymous result so visitors can see their chart before signup.
    const isSynastry = purpose === 'synastry';
    const fingerprint = natalFingerprintFromInput({ birthDate, birthTime, lat, lon });
    let chartQuota: Awaited<ReturnType<typeof consumeChartQuota>> | Awaited<ReturnType<typeof getChartQuotaStatus>>;
    if (isLandingPreview) {
      chartQuota = {
        allowed: true,
        rebuildOwn: true,
        tier: 'free',
        limit: 0,
        used: 0,
        remaining: 0,
      };
    } else if (isSynastry) {
      chartQuota = await getChartQuotaStatus();
    } else {
      chartQuota = await consumeChartQuota(fingerprint);
    }
    if (!isLandingPreview && !isSynastry && !chartQuota.allowed) {
      const denied = chartQuotaDeniedResponse(chartQuota);
      return NextResponse.json(denied.body, { status: denied.status });
    }
    if (!isLandingPreview && isSynastry && chartQuota.code === 'CHART_AUTH_REQUIRED') {
      const denied = chartQuotaDeniedResponse(chartQuota);
      return NextResponse.json(denied.body, { status: denied.status });
    }



    console.log('[API] Normalized birth datetime:', {
      input: `${birthDate} ${birthTime}`,
      timeZone,
      utcBirthDate,
      utcBirthTime,
      lat,
      lon,
    });

    const birthClockMeta = {
      inputBirthDate: birthDate,
      inputBirthTime: birthTime,
      utcBirthDate,
      utcBirthTime,
      timeZone,
    };

    // Prefer local Swiss Ephemeris engine
    try {
      console.log('[API] Attempting Swiss engine calculation...');
      const swissData = calculateSwissBirthChart(
        utcBirthDate,
        utcBirthTime,
        lat,
        lon,
        {
          includeTransits: isLandingPreview,
          includeProgressed: !isLandingPreview,
          includeElectional: !isLandingPreview,
        }
      );

      const moonSign = swissData?.positions?.find((p: any) => p.name === 'Moon')?.sign;
      if (readChartCalculationSource(swissData) === 'mock-fallback') {
        throw new EphemerisUnavailableError('Swiss engine returned a demo chart');
      }

      console.log('[API] ✓ Swiss engine success, moonSign:', moonSign);
      const taggedSwissData = tagSourceMetadata(swissData, 'swiss-real', appliedOffsetHours, birthClockMeta);
      const mbtiDual = getMBTIDual(taggedSwissData);
      return NextResponse.json({
        success: true,
        source: 'swiss-real',
        quota: {
          limit: chartQuota.limit,
          used: chartQuota.used,
          remaining: chartQuota.remaining,
        },
        data: {
          ...taggedSwissData,
          personalitySnapshot: {
            hardware: mbtiDual.hardware.type,
            firmware: mbtiDual.firmware.type,
            finalType: mbtiDual.type,
            finalConfidence: mbtiDual.confidence,
          },
        },
      });
    } catch (err) {
      console.log('[API] ✗ Swiss engine failed:', err instanceof Error ? err.message : String(err));
      console.log('[API] Stack:', err instanceof Error ? err.stack : 'no stack');
      try {
        console.log('[API] Attempting fallback engine...');
        const chartData = calculateFallbackBirthChart(utcBirthDate, utcBirthTime, lat, lon);
        const fallbackMoon = chartData?.positions?.find((p: any) => p.name === 'Moon')?.sign;
        console.log('[API] ✓ Fallback engine success, moonSign:', fallbackMoon);
        const taggedFallbackData = tagSourceMetadata(chartData, 'mock-fallback', appliedOffsetHours, birthClockMeta);
        const mbtiDual = getMBTIDual(taggedFallbackData);
        return NextResponse.json({
          success: true,
          source: 'mock-fallback',
          quota: {
            limit: chartQuota.limit,
            used: chartQuota.used,
            remaining: chartQuota.remaining,
          },
          data: {
            ...taggedFallbackData,
            personalitySnapshot: {
              hardware: mbtiDual.hardware.type,
              firmware: mbtiDual.firmware.type,
              finalType: mbtiDual.type,
              finalConfidence: mbtiDual.confidence,
            },
          },
          fallback: true,
        });
      } catch (fallbackError) {
        console.error('[API] ✗ Fallback engine failed:', fallbackError);
        throw fallbackError;
      }
    }
  } catch (error) {
    console.error('[API] Calculate birth chart error:', error);
    const errorMessage = error instanceof Error ? error.message : 'Failed to calculate birth chart';
    return NextResponse.json({ success: false, error: errorMessage, details: String(error) }, { status: error instanceof RangeError ? 400 : 500 });
  }
}
