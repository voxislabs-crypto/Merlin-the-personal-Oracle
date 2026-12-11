import { NextResponse } from 'next/server';
import { normalizeBirthTimeFromCoordinates } from '@/lib/astrology/birth-timezone.server';
import { calculateBirthChart } from '@/lib/engine';
import { calculateBirthChart as calculateBirthChartFallback } from '@/lib/engine-fallback';
import { chartSourceOf } from '@/lib/chart-provenance';
import { getMBTIDualReads } from '@/lib/personality/fusion';
import { buildDualOverlay } from '@/lib/personality/dual-overlay';
import { BirthChartData } from '@/types/astrology';
import { validateFeatureAccess } from '@/lib/subscription-validation';

export async function POST(request: Request) {
  console.log('[Personality] Received request for dual-layer MBTI derivation');
  
  // Check subscription tier
  const hasAccess = await validateFeatureAccess('canAccessPersonality');
  if (!hasAccess) {
    return NextResponse.json(
      {
        success: false,
        error: 'MBTI Integration is not available on the free tier',
        code: 'FEATURE_NOT_AVAILABLE',
      },
      { status: 403 }
    );
  }
  
  try {
    const body = await request.json();
    const { birthDate, birthTime, lat, lon, retrogradeOverlay } = body;
    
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
      natalChart = calculateBirthChart(
        utcBirthDate,
        utcBirthTime,
        lat || 0,
        lon || 0,
        { includePatterns: false, includeTransits: false }
      ) as BirthChartData;
      console.log('[Personality] Using Swiss Ephemeris engine');
    } catch (swephError) {
      console.log('[Personality] Swiss Ephemeris failed, using fallback:', swephError);
      natalChart = calculateBirthChartFallback(
        utcBirthDate,
        utcBirthTime,
        lat || 0,
        lon || 0
      ) as BirthChartData;
    }
    const source = chartSourceOf(natalChart);

    // Score overlay-off and overlay-on from the same natal so You can flip INFJ/INFP without a second POST.
    const overlayOn = Boolean(retrogradeOverlay);
    const reads = getMBTIDualReads(natalChart);
    const mbtiDual = overlayOn ? reads.rx : reads.base;
    const dualOverlayBase = buildDualOverlay(natalChart, reads.base);
    const dualOverlayRx =
      reads.rx.firmware.type === reads.base.firmware.type &&
      reads.rx.hardware.type === reads.base.hardware.type
        ? dualOverlayBase
        : buildDualOverlay(natalChart, reads.rx);
    const dualOverlay = overlayOn ? dualOverlayRx : dualOverlayBase;

    // Log results
    console.log('[Personality] Hardware Mascot:', mbtiDual.hardware.type, `(${mbtiDual.hardware.confidence}%)`);
    console.log('[Personality] Firmware Inner Core:', mbtiDual.firmware.type, `(${mbtiDual.firmware.confidence}%)`);
    console.log('[Personality] Base Core:', reads.base.firmware.type, 'Rx Core:', reads.rx.firmware.type);
    console.log('[Personality] Final Type (with override):', mbtiDual.type);

    return NextResponse.json({
      success: true,
      source,
      data: { 
        hardware: mbtiDual.hardware.type,
        firmware: mbtiDual.firmware.type,
        firmwareBase: reads.base.firmware.type,
        firmwareRx: reads.rx.firmware.type,
        finalType: mbtiDual.type,
        finalConfidence: mbtiDual.confidence,
        timezoneOffsetHours: appliedOffsetHours,
        birthTimeZone: timeZone,
        dualOverlay,
        dualOverlayBase,
        dualOverlayRx,
      }
    });
  } catch (error) {
    console.error('[Personality] Error deriving MBTI:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json(
      { success: false, error: errorMessage },
      { status: error instanceof RangeError ? 400 : 500 }
    );
  }
}
