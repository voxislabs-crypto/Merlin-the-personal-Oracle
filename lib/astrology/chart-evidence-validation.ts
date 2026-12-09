import type { HousePosition } from '@/types/astrology';

export type SupportedHouseSystem = 'Placidus' | 'Whole Sign' | 'Equal';

export const EVIDENCE_COORDINATE_TOLERANCE = 0.01;

const MAJOR_NATAL_ASPECTS = [
  { type: 'Conjunction', angle: 0, orb: 10 },
  { type: 'Sextile', angle: 60, orb: 6 },
  { type: 'Square', angle: 90, orb: 8 },
  { type: 'Trine', angle: 120, orb: 8 },
  { type: 'Opposition', angle: 180, orb: 10 },
] as const;

const SIGNS = [
  'Aries',
  'Taurus',
  'Gemini',
  'Cancer',
  'Leo',
  'Virgo',
  'Libra',
  'Scorpio',
  'Sagittarius',
  'Capricorn',
  'Aquarius',
  'Pisces',
] as const;

export interface ZodiacCoordinates {
  sign: string;
  degree: number;
  minute: number;
}

export interface HouseGeometryResult {
  valid: boolean;
  system: SupportedHouseSystem;
  reason?: string;
}

export function normalizeLongitude(longitude: number): number {
  return ((longitude % 360) + 360) % 360;
}

export function circularDistance(left: number, right: number): number {
  const difference = Math.abs(normalizeLongitude(left) - normalizeLongitude(right));
  return Math.min(difference, 360 - difference);
}

export function circularMidpoint(left: number, right: number): number {
  const forwardDifference = normalizeLongitude(right) - normalizeLongitude(left);
  const shortestDifference = ((forwardDifference + 540) % 360) - 180;
  return normalizeLongitude(left + shortestDifference / 2);
}

export function zodiacCoordinates(longitude: number): ZodiacCoordinates | null {
  if (!Number.isFinite(longitude) || longitude < 0 || longitude >= 360) return null;
  const signIndex = Math.floor(longitude / 30);
  const degree = Math.floor(longitude % 30);
  const minute = Math.floor(((longitude % 30) - degree) * 60);
  return { sign: SIGNS[signIndex], degree, minute };
}

export function getMajorNatalAspect(
  left: number,
  right: number,
): { type: (typeof MAJOR_NATAL_ASPECTS)[number]['type']; orb: number } | null {
  if (
    !Number.isFinite(left) ||
    !Number.isFinite(right) ||
    left < 0 ||
    left >= 360 ||
    right < 0 ||
    right >= 360
  ) {
    return null;
  }
  const separation = circularDistance(left, right);
  for (const aspect of MAJOR_NATAL_ASPECTS) {
    const orb = Math.abs(separation - aspect.angle);
    if (orb <= aspect.orb) return { type: aspect.type, orb };
  }
  return null;
}

function longitudeOf(house: HousePosition): number | undefined {
  const longitude = house.longitude ?? house.position;
  return typeof longitude === 'number' && Number.isFinite(longitude) ? longitude : undefined;
}

function sameAngle(left: number, right: number): boolean {
  return circularDistance(left, right) <= EVIDENCE_COORDINATE_TOLERANCE;
}

export function validateHouseGeometry(
  houses: HousePosition[],
  ascendantLongitude: number,
  mcLongitude: number,
  system: SupportedHouseSystem,
): HouseGeometryResult {
  if (houses.length !== 12) {
    return { valid: false, system, reason: `Expected 12 house cusps; received ${houses.length}.` };
  }
  if (
    !Number.isFinite(ascendantLongitude) ||
    ascendantLongitude < 0 ||
    ascendantLongitude >= 360 ||
    !Number.isFinite(mcLongitude) ||
    mcLongitude < 0 ||
    mcLongitude >= 360
  ) {
    return { valid: false, system, reason: 'Ascendant or Midheaven is outside the 0–360° range.' };
  }

  const sorted = [...houses].sort((a, b) => a.house - b.house);
  if (!sorted.every((house, index) => house.house === index + 1)) {
    return { valid: false, system, reason: 'House labels must contain each integer from 1 through 12 exactly once.' };
  }

  const cusps: number[] = [];
  for (const house of sorted) {
    const longitude = longitudeOf(house);
    if (longitude === undefined || longitude < 0 || longitude >= 360) {
      return { valid: false, system, reason: `House ${house.house} has no valid cusp longitude.` };
    }
    if (
      house.longitude !== undefined &&
      house.position !== undefined &&
      !sameAngle(house.longitude, house.position)
    ) {
      return { valid: false, system, reason: `House ${house.house} longitude and position fields disagree.` };
    }
    const coordinates = zodiacCoordinates(longitude);
    if (
      !coordinates ||
      house.sign !== coordinates.sign ||
      house.degree !== coordinates.degree ||
      house.minute !== coordinates.minute
    ) {
      return { valid: false, system, reason: `House ${house.house} sign/degree/minute does not match its cusp longitude.` };
    }
    cusps.push(longitude);
  }

  const spans = cusps.map((cusp, index) =>
    normalizeLongitude(cusps[(index + 1) % cusps.length] - cusp),
  );
  if (spans.some((span) => span <= EVIDENCE_COORDINATE_TOLERANCE)) {
    return { valid: false, system, reason: 'House cusps must advance strictly in house-number order without duplicates.' };
  }

  for (let index = 0; index < 6; index += 1) {
    if (!sameAngle(cusps[index] + 180, cusps[index + 6])) {
      return {
        valid: false,
        system,
        reason: `House ${index + 1} and house ${index + 7} are not opposite cusps.`,
      };
    }
  }

  const equalSpacing = spans.every(
    (span) => Math.abs(span - 30) <= EVIDENCE_COORDINATE_TOLERANCE,
  );
  if (system === 'Equal') {
    if (!equalSpacing || !sameAngle(cusps[0], ascendantLongitude)) {
      return { valid: false, system, reason: 'Equal houses require 30° cusps beginning at the Ascendant.' };
    }
  } else if (system === 'Whole Sign') {
    const ascendant = zodiacCoordinates(ascendantLongitude);
    const firstCusp = zodiacCoordinates(cusps[0]);
    if (
      !equalSpacing ||
      !ascendant ||
      !firstCusp ||
      firstCusp.degree !== 0 ||
      firstCusp.minute !== 0 ||
      firstCusp.sign !== ascendant.sign
    ) {
      return { valid: false, system, reason: 'Whole Sign houses require sign-boundary cusps beginning in the Ascendant sign.' };
    }
  } else if (
    !sameAngle(cusps[0], ascendantLongitude) ||
    !sameAngle(cusps[9], mcLongitude)
  ) {
    return { valid: false, system, reason: 'Placidus house 1 must match the Ascendant and house 10 the Midheaven.' };
  }

  return { valid: true, system };
}
