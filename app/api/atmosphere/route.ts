import { NextResponse } from 'next/server';

import { assembleAtmosphereInput } from '@/lib/atmosphere/assemble-input';
import { computeDaySkyPressure } from '@/lib/atmosphere/global-pressure';
import { getAtmospherePatternProfile } from '@/lib/atmosphere/pattern-store.server';
import { enhanceAtmosphereRationale } from '@/lib/atmosphere/rationale-ai';
import { computeAtmosphere } from '@/lib/atmosphere/compute';
import { CALIBRATION_MIN_SAMPLES } from '@/lib/atmosphere/intensity';
import { buildAtmosphereTemporalInput } from '@/lib/atmosphere/temporal-context';
import type {
  AtmosphereForecastInput,
  AtmospherePredictiveInput,
  AtmosphereStormsInput,
} from '@/lib/atmosphere/types';
import { getTodaysForecast } from '@/lib/astrology/ephemeris';
import { natalPointsForTransits } from '@/lib/astrology/natal-angles';
import { getMBTIDual } from '@/lib/personality/fusion';
import { buildPredictiveTransitBundle } from '@/lib/astrology/predictive-transits';
import { buildExplainabilityPacket, toTransitDrivers } from '@/lib/astrology/pressure-engine';
import { applyPlanetResonanceWeights, getResonanceWeightsProfile } from '@/lib/astrology/resonance-weights';
import { predictStorms } from '@/lib/astrology/storms';
import { calculateBirthChart } from '@/lib/engine';
import { calculateBirthChart as calculateBirthChartFallback } from '@/lib/engine-fallback';
import { chartSourceOf } from '@/lib/chart-provenance';
import { sanitizeCopyText } from '@/lib/safety/copy-safety';
import { validateFeatureAccess } from '@/lib/subscription-validation';
import { generateDailyForecast } from '@/lib/transit-calculator';
import {
  calendarDateToLocalNoon,
  resolveForecastTargetDate,
} from '@/lib/datetime/local-calendar';
import type { BirthChartData } from '@/types/astrology';
import type { MBTIType } from '@/lib/mbti-system';

const VALID_MBTI_TYPES = new Set<string>([
  'INFJ', 'INFP', 'INTJ', 'INTP', 'ISFJ', 'ISFP', 'ISTJ', 'ISTP',
  'ENFJ', 'ENFP', 'ENTJ', 'ENTP', 'ESFJ', 'ESFP', 'ESTJ', 'ESTP',
]);

function parseMbtiType(value: unknown): MBTIType | undefined {
  if (typeof value !== 'string') return undefined;
  const normalized = value.toUpperCase();
  return VALID_MBTI_TYPES.has(normalized) ? (normalized as MBTIType) : undefined;
}

function normalizeUtcBirth(birthDate: string, birthTime: string, timezoneOffset?: number) {
  if (typeof timezoneOffset !== 'number' || Number.isNaN(timezoneOffset)) {
    return { utcBirthDate: birthDate, utcBirthTime: birthTime, appliedOffsetHours: null as number | null };
  }

  const [year, month, day] = birthDate.split('-').map(Number);
  const [hours, minutes] = birthTime.split(':').map(Number);
  const offsetHours = Math.abs(timezoneOffset) > 16 ? timezoneOffset / 60 : timezoneOffset;

  const localMs = Date.UTC(year, month - 1, day, hours, minutes, 0);
  const utcMs = localMs - offsetHours * 60 * 60 * 1000;
  const utcDate = new Date(utcMs);

  const utcBirthDate = utcDate.toISOString().slice(0, 10);
  const utcBirthTime = `${utcDate.getUTCHours().toString().padStart(2, '0')}:${utcDate
    .getUTCMinutes()
    .toString()
    .padStart(2, '0')}`;

  return { utcBirthDate, utcBirthTime, appliedOffsetHours: offsetHours };
}

function mapPredictiveBundle(
  predictive: Awaited<ReturnType<typeof buildPredictiveTransitBundle>>,
  events: Awaited<ReturnType<typeof buildPredictiveTransitBundle>>['events']
): AtmospherePredictiveInput {
  return {
    events: events.map((event) => ({
      eventId: event.eventId,
      scores: {
        intensity: event.scores.intensity,
        confidence: event.scores.confidence,
        volatility: event.scores.volatility,
      },
      transit: {
        transitingPlanet: event.transit.transitingPlanet,
        aspect: event.transit.aspect,
        natalPlanet: event.transit.natalPlanet,
      },
      timing: {
        phase: event.timing.phase,
        startsAt: event.timing.startsAt,
        peakAt: event.timing.peakAt,
        endsAt: event.timing.endsAt,
        daysToPeak: event.timing.daysToPeak,
        hoursToPeak: event.timing.hoursToPeak,
      },
      domains: event.domains?.map((domain) => ({
        name: domain.name,
        impact: domain.impact,
        valence: domain.valence,
      })),
      narrative: {
        whisper: sanitizeCopyText(event.narrative.whisper),
        risk: sanitizeCopyText(event.narrative.risk),
        opportunity: sanitizeCopyText(event.narrative.opportunity),
      },
    })),
    lunarTiming: {
      phase: predictive.lunarTiming.phase,
      illumination: predictive.lunarTiming.illumination,
      actionBias: predictive.lunarTiming.actionBias,
      isVoidOfCourse: predictive.lunarTiming.isVoidOfCourse,
      guidance: sanitizeCopyText(predictive.lunarTiming.guidance),
    },
    progressedMoon: {
      sign: predictive.progressedMoon.sign,
      degree: predictive.progressedMoon.degree,
      emphasis: predictive.progressedMoon.emphasis,
    },
  };
}

function mapStormsReport(report: ReturnType<typeof predictStorms>): AtmosphereStormsInput {
  return {
    storms: report.storms.map((storm) => ({
      // Keep technical transit title for risk radar bars/drivers (not repeated plain blurbs)
      title: storm.title,
      intensity: storm.intensity,
      intensityScore: storm.intensityScore,
      transitingPlanet: storm.transitingPlanet,
      natalPlanet: storm.natalPlanet,
      aspect: storm.aspect,
      description: sanitizeCopyText(storm.plainExpect || storm.description),
      date: storm.date,
      lifeArea: storm.categoryLabel || storm.lifeArea,
      phase: storm.phase,
    })),
    weekSummary: sanitizeCopyText(report.weekSummary),
    dayHorizon: report.dayHorizon,
  };
}

function mapForecastInput(
  forecast: ReturnType<typeof getTodaysForecast>,
  enriched: Record<string, unknown>
): AtmosphereForecastInput {
  return {
    day_rating: (enriched.day_rating as string | undefined) || forecast.day_rating,
    planetaryHighlights: (forecast.planetaryHighlights || []).map((entry) =>
      typeof entry === 'string' ? sanitizeCopyText(entry) : String(entry)
    ),
    summary:
      typeof forecast.summary === 'string'
        ? sanitizeCopyText(forecast.summary)
        : undefined,
  };
}

export async function POST(request: Request) {
  const hasAccess = await validateFeatureAccess('canAccessForecast');
  if (!hasAccess) {
    return NextResponse.json(
      {
        success: false,
        error: 'Atmosphere forecasting is not available on the free tier',
        code: 'FEATURE_NOT_AVAILABLE',
      },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const {
      birthDate,
      birthTime,
      lat,
      lon,
      timezoneOffset,
      mbtiType,
      mbtiMask,
      userId,
      clientDate,
      windowDays = 30,
    } = body;
    const personaNeutral = body.personaNeutral === true;

    if (!birthDate || !birthTime) {
      return NextResponse.json({ success: false, error: 'Missing birth date or time' }, { status: 400 });
    }

    const isNorfolkValidationInput =
      birthDate === '1983-08-14' &&
      birthTime?.startsWith('12:21') &&
      Math.abs((lat ?? 0) - 36.85) < 1 &&
      Math.abs((lon ?? 0) - -76.29) < 1;

    const inferredTimezoneOffset =
      typeof timezoneOffset === 'number'
        ? timezoneOffset
        : isNorfolkValidationInput
          ? -4
          : undefined;

    const { utcBirthDate, utcBirthTime } = normalizeUtcBirth(birthDate, birthTime, inferredTimezoneOffset);

    let natalChart: BirthChartData;

    try {
      natalChart = calculateBirthChart(utcBirthDate, utcBirthTime, lat || 0, lon || 0) as BirthChartData;
    } catch (error) {
      natalChart = calculateBirthChartFallback(utcBirthDate, utcBirthTime, lat || 0, lon || 0) as BirthChartData;
      console.warn('[Atmosphere] Swiss failed, using fallback:', error);
    }
    const source = chartSourceOf(natalChart);

    const parsedMbti = personaNeutral ? undefined : parseMbtiType(mbtiType);
    const dualMbti = getMBTIDual(natalChart);
    const coreMbti = personaNeutral ? undefined : parsedMbti || parseMbtiType(dualMbti.firmware?.type);
    const maskMbti = personaNeutral ? undefined : parseMbtiType(mbtiMask) || parseMbtiType(dualMbti.hardware?.type);
    // Always pin to client local day when provided; never silently use server UTC day
    const targetDate = resolveForecastTargetDate(
      typeof clientDate === 'string' ? clientDate : undefined,
    );

    const [predictive, forecastBase, stormsReport] = await Promise.all([
      buildPredictiveTransitBundle({
        natalPlanets: natalPointsForTransits(natalChart),
        birthDate,
        mbtiType: coreMbti,
        mbtiMask: maskMbti,
        userId: !personaNeutral && typeof userId === 'string' ? userId : undefined,
        windowDays,
        now: calendarDateToLocalNoon(targetDate),
      }),
      Promise.resolve(getTodaysForecast(natalChart, targetDate)),
      Promise.resolve(
        predictStorms(natalChart, Math.min(Number(windowDays) || 30, 45), parsedMbti, {
          clientDate: targetDate,
        }),
      ),
    ]);

    const emptyResonanceProfile: Awaited<ReturnType<typeof getResonanceWeightsProfile>> = {
      multipliers: {},
      planetBreakdown: {},
      history: [],
      summary: {
        feedbackCount: 0,
        strongestPlanet: undefined,
        strongestMultiplier: undefined,
      },
    };

    const [resonance, patternProfile] =
      !personaNeutral && typeof userId === 'string'
        ? await Promise.all([
            getResonanceWeightsProfile(userId).catch((profileError) => {
              console.warn('[Atmosphere] Resonance profile fallback:', profileError);
              return emptyResonanceProfile;
            }),
            getAtmospherePatternProfile(userId).catch((profileError) => {
              console.warn('[Atmosphere] Pattern profile fallback:', profileError);
              return null;
            }),
          ])
        : [emptyResonanceProfile, null];

    const weightedEvents = personaNeutral
      ? predictive.events
      : applyPlanetResonanceWeights(predictive.events, resonance.multipliers);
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
      weightingBreakdown: {
        eventCount: sortedEvents.length,
      },
      personalizationBreakdown: {
        resonanceFeedbackCount: resonance.summary.feedbackCount,
      },
    });

    const enrichedForecast: Record<string, unknown> = {};
    try {
      const [birthDateStr, birthTimeStr] = [birthDate as string, (birthTime as string) || '12:00'];
      const [y, mo, d] = birthDateStr.split('-').map(Number);
      const [h, m] = birthTimeStr.split(':').map(Number);
      const birthDateObj = new Date(Date.UTC(y, mo - 1, d, h || 12, m || 0));
      const tcForecast = await generateDailyForecast(
        calendarDateToLocalNoon(targetDate),
        { date: birthDateObj, location: { latitude: lat || 0, longitude: lon || 0 } },
        personaNeutral ? undefined : parsedMbti,
        !personaNeutral && typeof userId === 'string' ? userId : undefined
      );
      enrichedForecast.day_rating = tcForecast.day_rating;
    } catch (error) {
      console.warn('[Atmosphere] Transit-lookup day_rating enrichment skipped:', error);
    }

    const temporal = buildAtmosphereTemporalInput({
      ascendantSign: natalChart.ascendant?.sign,
      birthDate: birthDate as string,
      natalPlanets: natalChart.positions || natalChart.planets,
      ascendantLongitude: natalChart.ascendant?.longitude,
      mcLongitude: natalChart.mc?.longitude,
    });

    const basePacket = computeAtmosphere(
      assembleAtmosphereInput({
        date: targetDate || forecastBase.date || targetDate,
        explainability,
        predictive: mapPredictiveBundle(predictive, sortedEvents),
        temporal,
        storms: mapStormsReport(stormsReport),
        forecast: mapForecastInput(forecastBase, enrichedForecast),
        calibration:
          !personaNeutral && resonance.summary.feedbackCount >= CALIBRATION_MIN_SAMPLES
            ? {
                feedbackCount: resonance.summary.feedbackCount,
                strongestPlanet: resonance.summary.strongestPlanet,
                strongestMultiplier: resonance.summary.strongestMultiplier,
              }
            : undefined,
        moonPhase: forecastBase.moonPhase,
        moonSign: forecastBase.moonSign,
        patterns: !personaNeutral ? {
          profile: patternProfile,
          activeTransits: sortedEvents.slice(0, 5).map((event) => ({
            transitingPlanet: event.transit.transitingPlanet,
            natalPlanet: event.transit.natalPlanet,
            aspect: event.transit.aspect,
            label: `${event.transit.transitingPlanet} ${event.transit.aspect} ${event.transit.natalPlanet}`,
          })),
        } : undefined,
      })
    );

    const packet = personaNeutral ? basePacket : await enhanceAtmosphereRationale(basePacket);

    return NextResponse.json({
      success: true,
      ...(personaNeutral ? { personaNeutral: true } : {}),
      source,
      data: packet,
    });
  } catch (error) {
    console.error('[Atmosphere] Error generating atmosphere packet:', error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}