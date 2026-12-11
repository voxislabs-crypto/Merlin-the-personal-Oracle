// API Route: Storms & Navigations
import { normalizeBirthTimeFromCoordinates } from '@/lib/astrology/birth-timezone.server';
// Detects challenging life-weather windows and packages them as a storm playbook
// (category · confidence · when · actionable steps)
import { NextResponse } from "next/server";
import { calculateBirthChart } from "@/lib/engine";
import { calculateBirthChart as calculateBirthChartFallback } from "@/lib/engine-fallback";
import { chartSourceOf } from "@/lib/chart-provenance";
import { predictStorms } from "@/lib/astrology/storms";
import { BirthChartData } from "@/types/astrology";
import { MBTIType } from "@/shared/schema";
import { generateChartHash, serverCache } from "@/lib/cache-service";
import { validateFeatureAccess } from "@/lib/subscription-validation";

export async function POST(request: Request) {
  console.log("[Storms] Received request for weekly storm forecast");
  const TTL_24H_MS = 24 * 60 * 60 * 1000;

  const hasAccess = await validateFeatureAccess("canAccessStorms");
  if (!hasAccess) {
    return NextResponse.json(
      {
        success: false,
        error: "Storm radar is not available on the free tier",
        code: "FEATURE_NOT_AVAILABLE",
      },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const { birthDate, birthTime, lat, lon, mbtiType, daysAhead = 30, clientDate } = body;

    if (!birthDate || !birthTime) {
      return NextResponse.json(
        { success: false, error: "Missing birth date or time" },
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
        lat ?? 0,
        lon ?? 0,
        { includePatterns: false, includeTransits: false }
      ) as BirthChartData;
      console.log("[Storms] Using Swiss Ephemeris engine");
    } catch (swephError) {
      console.warn("[Storms] Swiss Ephemeris failed, using fallback:", swephError);
      natalChart = calculateBirthChartFallback(
        utcBirthDate,
        utcBirthTime,
        lat ?? 0,
        lon ?? 0
      ) as BirthChartData;
    }
    const source = chartSourceOf(natalChart);

    const safeDaysAhead = Math.max(1, Math.min(45, Number(daysAhead) || 30));
    const cacheHash = generateChartHash(
      birthDate,
      birthTime,
      Number(lat ?? 0),
      Number(lon ?? 0),
      { useGrok: false, houseSystem: `storms-${safeDaysAhead}`, tone: "direct" }
    );
    const cacheKey = `storms:v6:${cacheHash}:${source}:${mbtiType || "none"}:${typeof clientDate === 'string' ? clientDate : 'server'}`;
    const cached = serverCache.get<{ cachedAt: number; data: any }>(cacheKey);
    if (cached && Date.now() - cached.cachedAt < TTL_24H_MS) {
      return NextResponse.json({
        success: true,
        cached: true,
        source,
        data: { ...cached.data, timezoneOffsetHours: appliedOffsetHours },
      });
    }

    // Run storm detection
    const stormsReport = predictStorms(
      natalChart,
      safeDaysAhead,
      mbtiType as MBTIType | undefined,
      { clientDate: typeof clientDate === 'string' ? clientDate : undefined },
    );

    serverCache.set(cacheKey, { cachedAt: Date.now(), data: stormsReport });

    console.log(
      `[Storms] Detected ${stormsReport.storms.length} storms, ${stormsReport.clearDays.length} clear days (${safeDaysAhead}d)`
    );

    return NextResponse.json({
      success: true,
      source,
      data: { ...stormsReport, timezoneOffsetHours: appliedOffsetHours },
    });
  } catch (error) {
    console.error("[Storms] Error detecting storms:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ success: false, error: message }, { status: error instanceof RangeError ? 400 : 500 });
  }
}
