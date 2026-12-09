import { calendarDateFromInstant } from '@/lib/datetime/local-calendar';
import { assembleAtmosphereInput } from '@/lib/atmosphere/assemble-input';
import type {
  AtmosphereCheckinInput,
  AtmospherePredictiveInput,
  AtmospherePressureWindowSource,
  AtmosphereStormInput,
  ComputeAtmosphereInput,
} from '@/lib/atmosphere/types';
import type { BirthChartData } from '@/types/astrology';

const AUTOMATIC_STREAK_CHECKIN_NOTE = 'Auto check-in from dashboard streak refresh.';

export interface AtmosphereForecastSource {
  date?: string;
  summary?: string;
  planetaryHighlights?: string[];
  moonPhase?: string;
  moonSign?: string;
  day_rating?: string;
}

export interface AtmosphereStormSource {
  id?: string;
  date: string;
  title: string;
  intensity: 'severe' | 'moderate' | 'mild';
  intensityScore?: number;
  transitingPlanet: string;
  natalPlanet: string;
  aspect: string;
  lifeArea: string;
  phase?: 'brewing' | 'peak';
  description?: string;
  navigation?: string;
  personalityReaction?: string;
}

export interface AtmosphereTransitFact {
  transitingPlanet: string;
  transitingSign: string;
  natalPlanet: string;
  natalSign?: string;
  aspect: string;
  orb: number;
  exact: boolean;
}

export interface AtmosphereTransitSource extends AtmosphereTransitFact {
  shortDescription?: string;
  description?: string;
}

export interface AtmosphereCheckinRecord {
  createdAt: string;
  mood: number | null;
  stress: number | null;
  energy: number | null;
  confidence: number | null;
  notes: string | null;
}

export interface AtmospherePersonalityLayer {
  label: string;
  sublabel: string;
  mbtiType: string;
  confidence: number;
  archetype: string;
  description: string;
}

export interface AtmospherePersonalitySource {
  /** Existing personality service calls firmware the Core. */
  firmware?: AtmospherePersonalityLayer | null;
  /** Existing personality service calls hardware the Mask. */
  hardware?: AtmospherePersonalityLayer | null;
}

export interface AtmosphereServiceSnapshot {
  date: string;
  pressureWindow?: AtmospherePressureWindowSource | null;
  forecast?: AtmosphereForecastSource | null;
  storms?: AtmosphereStormSource[] | null;
  transits?: AtmosphereTransitSource[] | null;
  checkins?: AtmosphereCheckinRecord[] | null;
  chart?: BirthChartData | null;
  personality?: AtmospherePersonalitySource | null;
}

export interface AdaptedAtmosphereSources {
  input: ComputeAtmosphereInput;
  context: {
    chart: BirthChartData | null;
    currentTransits: AtmosphereTransitFact[];
    core: AtmospherePersonalityLayer | null;
    mask: AtmospherePersonalityLayer | null;
  };
}

function isValidScale(value: number | null): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 1 && value <= 10;
}

function adaptCheckin(
  entries: AtmosphereCheckinRecord[] | null | undefined,
  date: string,
): AtmosphereCheckinInput | null {
  const entry = (entries || []).find(
    (candidate) =>
      candidate.notes?.trim() !== AUTOMATIC_STREAK_CHECKIN_NOTE &&
      calendarDateFromInstant(candidate.createdAt) === date &&
      isValidScale(candidate.mood) &&
      isValidScale(candidate.stress) &&
      isValidScale(candidate.energy),
  );
  if (!entry || !isValidScale(entry.mood) || !isValidScale(entry.stress) || !isValidScale(entry.energy)) {
    return null;
  }

  return {
    mood: entry.mood,
    stress: entry.stress,
    energy: entry.energy,
    confidence: isValidScale(entry.confidence) ? entry.confidence : null,
  };
}

function adaptForecast(
  forecast: AtmosphereForecastSource | null | undefined,
  date: string,
): Pick<AtmosphereForecastSource, 'summary' | 'planetaryHighlights' | 'moonPhase' | 'moonSign'> | null {
  if (!forecast || forecast.date !== date) return null;

  return {
    summary: forecast.summary,
    planetaryHighlights: forecast.planetaryHighlights,
    moonPhase: forecast.moonPhase,
    moonSign: forecast.moonSign,
  };
}

function adaptPredictive(
  pressureWindow: AtmospherePressureWindowSource | null,
): AtmospherePredictiveInput | null {
  if (!pressureWindow) return null;

  const predictive = pressureWindow.predictive;
  return {
    events: predictive.events.map((event) => ({
      eventId: event.eventId,
      scores: event.scores
        ? {
            intensity: event.scores.intensity,
            confidence: event.scores.confidence,
            volatility: event.scores.volatility,
          }
        : undefined,
      transit: event.transit
        ? {
            transitingPlanet: event.transit.transitingPlanet,
            aspect: event.transit.aspect,
            natalPlanet: event.transit.natalPlanet,
          }
        : undefined,
      timing: event.timing
        ? {
            phase: event.timing.phase,
            startsAt: event.timing.startsAt,
            peakAt: event.timing.peakAt,
            endsAt: event.timing.endsAt,
            daysToPeak: event.timing.daysToPeak,
            hoursToPeak: event.timing.hoursToPeak,
          }
        : undefined,
      domains: event.domains?.map((domain) => ({
        name: domain.name,
        impact: domain.impact,
        valence: domain.valence,
      })),
      narrative: event.narrative
        ? {
            whisper: event.narrative.whisper,
            risk: event.narrative.risk,
            opportunity: event.narrative.opportunity,
          }
        : undefined,
    })),
    lunarTiming: {
      phase: predictive.lunarTiming.phase,
      illumination: predictive.lunarTiming.illumination,
      actionBias: predictive.lunarTiming.actionBias,
      isVoidOfCourse: predictive.lunarTiming.isVoidOfCourse,
      guidance: predictive.lunarTiming.guidance,
    },
    progressedMoon: {
      sign: predictive.progressedMoon.sign,
      degree: predictive.progressedMoon.degree,
      emphasis: predictive.progressedMoon.emphasis,
    },
  };
}

function adaptStorms(storms: AtmosphereStormSource[] | null | undefined): AtmosphereStormInput[] {
  return (storms || []).map((storm) => ({
    title: storm.title,
    intensity: storm.intensity,
    intensityScore: storm.intensityScore,
    transitingPlanet: storm.transitingPlanet,
    natalPlanet: storm.natalPlanet,
    aspect: storm.aspect,
    date: storm.date,
    lifeArea: storm.lifeArea,
    phase: storm.phase,
  }));
}

function adaptTransitFacts(
  transits: AtmosphereTransitSource[] | null | undefined,
): AtmosphereTransitFact[] {
  return (transits || []).map((transit) => ({
    transitingPlanet: transit.transitingPlanet,
    transitingSign: transit.transitingSign,
    natalPlanet: transit.natalPlanet,
    natalSign: transit.natalSign,
    aspect: transit.aspect,
    orb: transit.orb,
    exact: transit.exact,
  }));
}

export function adaptAtmosphereSources(
  snapshot: AtmosphereServiceSnapshot,
): AdaptedAtmosphereSources {
  const neutralPressure =
    snapshot.pressureWindow?.personaNeutral === true ? snapshot.pressureWindow : null;
  const forecast = adaptForecast(snapshot.forecast, snapshot.date);
  const checkin = adaptCheckin(snapshot.checkins, snapshot.date);

  return {
    input: assembleAtmosphereInput({
      date: snapshot.date,
      explainability: neutralPressure?.explainability,
      predictive: adaptPredictive(neutralPressure),
      forecast: forecast
        ? {
            summary: forecast.summary,
            planetaryHighlights: forecast.planetaryHighlights,
          }
        : null,
      storms: { storms: adaptStorms(snapshot.storms) },
      realityCheck: checkin ? { checkin } : null,
      moonPhase: forecast?.moonPhase,
      moonSign: forecast?.moonSign,
    }),
    context: {
      chart: snapshot.chart ?? null,
      currentTransits: adaptTransitFacts(snapshot.transits),
      core: snapshot.personality?.firmware ?? null,
      mask: snapshot.personality?.hardware ?? null,
    },
  };
}
