import { NextRequest, NextResponse } from "next/server";
import { calculateBirthChart } from "@/lib/engine-fallback";
import { normalizeBirthTimeFromCoordinates } from "@/lib/astrology/birth-timezone.server";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { birthDate, birthTime, lat, lon } = body;

    if (
      !birthDate ||
      !birthTime ||
      lat == null ||
      lon == null ||
      !Number.isFinite(Number(lat)) ||
      !Number.isFinite(Number(lon))
    ) {
      return NextResponse.json(
        { error: "Birth date, time, and valid birthplace coordinates are required" },
        { status: 400 }
      );
    }

    const normalized = normalizeBirthTimeFromCoordinates(
      birthDate,
      birthTime,
      Number(lat),
      Number(lon)
    );
    const chartData = calculateBirthChart(
      normalized.utcBirthDate,
      normalized.utcBirthTime,
      Number(lat),
      Number(lon)
    );

    return NextResponse.json({
      ...chartData,
      metadata: {
        ...(chartData.metadata || {}),
        inputBirthDate: birthDate,
        inputBirthTime: birthTime,
        utcBirthDate: normalized.utcBirthDate,
        utcBirthTime: normalized.utcBirthTime,
        birthTimeZone: normalized.timeZone,
        timezoneOffsetHours: normalized.appliedOffsetHours,
      },
      source: chartData.metadata?.calculationSource ?? 'mock-fallback',
    });
  } catch (error) {
    console.error("Chart calculation error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to calculate birth chart" },
      { status: error instanceof RangeError ? 400 : 500 }
    );
  }
}
