import { isAngularHouse, natalHouseOf } from '@/lib/astrology/natal-angles';
import {
  countNatalAspects,
  isChartRuler,
  natalImportance,
} from '@/lib/astrology/natal-sensitivity';
import {
  getAspect,
  getAspectInfluence,
  getFixedStarAspectType,
  getFixedStarDefinition,
} from '@/lib/astrology/advanced';
import {
  circularDistance,
  circularMidpoint,
  EVIDENCE_COORDINATE_TOLERANCE,
  getMajorNatalAspect,
  validateHouseGeometry,
  zodiacCoordinates,
  type SupportedHouseSystem,
} from '@/lib/astrology/chart-evidence-validation';
import { readChartCalculationSource } from '@/lib/chart-provenance';
import type {
  Aspect,
  AspectPattern,
  BirthChartData,
  Dignity,
  HousePosition,
  PlanetPosition,
} from '@/types/astrology';
import type {
  ChartCalculationSource,
  ChartEvidenceCategory,
  ChartEvidenceCoverage,
  ChartEvidenceFacts,
  ChartEvidenceIntegrityIssue,
  ChartEvidencePacket,
  ChartEvidenceRecord,
  ChartEvidenceRecordBase,
  ChartEvidenceSourceRef,
  EvidenceRankingReason,
  EvidenceReliability,
} from '@/types/chart-evidence';

export const CHART_EVIDENCE_SCHEMA_VERSION = '1.1.0';
export const CHART_EVIDENCE_ENGINE_VERSION = '1.1.0';
export const CHART_EVIDENCE_RANKING_MODEL = 'v1-heuristic-salience' as const;

const ZODIAC_SIGNS = [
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

const PLANETARY_BODIES = [
  'Sun',
  'Moon',
  'Mercury',
  'Venus',
  'Mars',
  'Jupiter',
  'Saturn',
  'Uranus',
  'Neptune',
  'Pluto',
] as const;

const ELEMENT_BY_SIGN: Record<string, 'Fire' | 'Earth' | 'Air' | 'Water'> = {
  Aries: 'Fire',
  Leo: 'Fire',
  Sagittarius: 'Fire',
  Taurus: 'Earth',
  Virgo: 'Earth',
  Capricorn: 'Earth',
  Gemini: 'Air',
  Libra: 'Air',
  Aquarius: 'Air',
  Cancer: 'Water',
  Scorpio: 'Water',
  Pisces: 'Water',
};

const MODALITY_BY_SIGN: Record<string, 'Cardinal' | 'Fixed' | 'Mutable'> = {
  Aries: 'Cardinal',
  Cancer: 'Cardinal',
  Libra: 'Cardinal',
  Capricorn: 'Cardinal',
  Taurus: 'Fixed',
  Leo: 'Fixed',
  Scorpio: 'Fixed',
  Aquarius: 'Fixed',
  Gemini: 'Mutable',
  Virgo: 'Mutable',
  Sagittarius: 'Mutable',
  Pisces: 'Mutable',
};

const ELEMENTS = ['Fire', 'Earth', 'Air', 'Water'] as const;
const MODALITIES = ['Cardinal', 'Fixed', 'Mutable'] as const;
const DIGNITY_TYPES = ['Domicile', 'Exaltation', 'Detriment', 'Fall', 'Triplicity', 'Term', 'Face'];
const DIGNITY_SCORES = [-5, -4, 1, 2, 3, 4, 5];

type Element = (typeof ELEMENTS)[number];
type Modality = (typeof MODALITIES)[number];
type RecordInput<Category extends ChartEvidenceCategory> = {
  id: string;
  category: Category;
  facts: ChartEvidenceFacts[Category];
  sourceRefs: ChartEvidenceSourceRef[];
  reliability: EvidenceReliability;
  calculationReliability?: EvidenceReliability;
  methodReliability?: EvidenceReliability;
  score: number;
  reasons: EvidenceRankingReason[];
};

function boundedScore(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function strengthFor(score: number): 'strong' | 'moderate' | 'supporting' {
  if (score >= 75) return 'strong';
  if (score >= 45) return 'moderate';
  return 'supporting';
}

function createRecord<Category extends ChartEvidenceCategory>(
  input: RecordInput<Category>,
): ChartEvidenceRecordBase<Category> {
  const score = boundedScore(input.score);
  return {
    id: input.id,
    category: input.category,
    facts: input.facts,
    sourceRefs: input.sourceRefs,
    reliability: input.reliability,
    calculationReliability: input.calculationReliability ?? input.reliability,
    methodReliability: input.methodReliability ?? 'high',
    ranking: {
      score,
      strength: strengthFor(score),
      reasons: input.reasons,
    },
  };
}

function validCoordinates(chart: BirthChartData): 'available' | 'missing' | 'invalid' {
  const coordinates = chart.birthData?.coordinates;
  if (!coordinates) return 'missing';
  if (
    !Number.isFinite(coordinates.lat) ||
    !Number.isFinite(coordinates.lon) ||
    coordinates.lat < -90 ||
    coordinates.lat > 90 ||
    coordinates.lon < -180 ||
    coordinates.lon > 180
  ) {
    return 'invalid';
  }
  return 'available';
}

function birthTimeStatus(chart: BirthChartData): 'available' | 'missing' | 'invalid' {
  const value = chart.birthData?.birthTime;
  if (typeof value !== 'string' || value.trim() === '') return 'missing';
  const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(value);
  if (!match) return 'invalid';
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  const second = match[3] === undefined ? 0 : Number(match[3]);
  return hour <= 23 && minute <= 59 && second <= 59 ? 'available' : 'invalid';
}

function coordinateProblem(
  longitude: number,
  sign: string,
  degree: number,
  minute: number,
): string | null {
  if (
    !Number.isFinite(longitude) ||
    longitude < 0 ||
    longitude >= 360 ||
    !Number.isInteger(degree) ||
    degree < 0 ||
    degree >= 30 ||
    !Number.isInteger(minute) ||
    minute < 0 ||
    minute >= 60 ||
    !ZODIAC_SIGNS.includes(sign as (typeof ZODIAC_SIGNS)[number])
  ) {
    return 'Position has an invalid longitude, sign, degree, or minute.';
  }

  const coordinates = zodiacCoordinates(longitude);
  if (
    !coordinates ||
    coordinates.sign !== sign ||
    coordinates.degree !== degree ||
    coordinates.minute !== minute
  ) {
    return 'Position sign/degree/minute does not match its supplied longitude.';
  }
  return null;
}

function positionProblem(position: PlanetPosition): string | null {
  return coordinateProblem(position.longitude, position.sign, position.degree, position.minute);
}

function chartAngleProblem(
  name: string,
  angle: { longitude: number; sign: string; degree: number; minute: number },
): string | null {
  return positionProblem({
    name,
    longitude: angle.longitude,
    latitude: 0,
    distance: 0,
    sign: angle.sign,
    degree: angle.degree,
    minute: angle.minute,
  });
}

function sortPositions(positions: PlanetPosition[]): PlanetPosition[] {
  return [...positions].sort(
    (a, b) =>
      a.name.localeCompare(b.name) ||
      a.longitude - b.longitude ||
      a.sign.localeCompare(b.sign) ||
      a.degree - b.degree ||
      a.minute - b.minute,
  );
}

function positionSource(position: PlanetPosition, includeRetrograde: boolean): ChartEvidenceSourceRef {
  const source: ChartEvidenceSourceRef = {
    kind: 'planet-position',
    path: 'positions',
    planet: position.name,
    longitude: position.longitude,
    sign: position.sign,
    degree: position.degree,
    minute: position.minute,
  };
  if (
    includeRetrograde &&
    typeof position.retrograde === 'boolean' &&
    source.kind === 'planet-position'
  ) {
    source.retrograde = position.retrograde;
  }
  return source;
}

function samePositionFacts(a: PlanetPosition, b: PlanetPosition): boolean {
  return (
    a.name === b.name &&
    a.longitude === b.longitude &&
    a.sign === b.sign &&
    a.degree === b.degree &&
    a.minute === b.minute &&
    a.house === b.house &&
    a.retrograde === b.retrograde
  );
}

function planetAliasesDiffer(chart: BirthChartData): boolean {
  const positions = Array.isArray(chart.positions) ? sortPositions(chart.positions) : [];
  const planets = Array.isArray(chart.planets) ? sortPositions(chart.planets) : [];
  return (
    positions.length !== planets.length ||
    positions.some((position, index) => !planets[index] || !samePositionFacts(position, planets[index]))
  );
}

function readHouseSystem(
  chart: BirthChartData,
  source: ChartCalculationSource,
): { system?: SupportedHouseSystem; unsupported?: string } {
  const extendedChart = chart as BirthChartData & {
    metadata?: BirthChartData['metadata'] & { houseSystem?: unknown };
    houseSystem?: BirthChartData['houseSystem'] & { system?: unknown };
  };
  const declared =
    extendedChart.metadata?.houseSystem ?? extendedChart.houseSystem?.system;
  if (declared === 'Placidus' || declared === 'Whole Sign' || declared === 'Equal') {
    return { system: declared };
  }
  if (
    declared === undefined &&
    source === 'swiss-real' &&
    Array.isArray(chart.houses) &&
    chart.houses.length === 12 &&
    Number.isFinite(chart.ascendant?.longitude)
  ) {
    const cusps = [...chart.houses]
      .sort((left, right) => left.house - right.house)
      .map((house) => house.longitude ?? house.position ?? Number.NaN);
    const spans = cusps.map((cusp, index) =>
      ((cusps[(index + 1) % cusps.length] - cusp + 360) % 360),
    );
    const equalSpacing = spans.every(
      (span) => Math.abs(span - 30) <= EVIDENCE_COORDINATE_TOLERANCE,
    );
    if (
      equalSpacing &&
      circularDistance(cusps[0], chart.ascendant.longitude) <=
        EVIDENCE_COORDINATE_TOLERANCE
    ) {
      return { system: 'Equal' };
    }
    const firstCusp = zodiacCoordinates(cusps[0]);
    const ascendant = zodiacCoordinates(chart.ascendant.longitude);
    if (
      equalSpacing &&
      firstCusp?.degree === 0 &&
      firstCusp.minute === 0 &&
      firstCusp.sign === ascendant?.sign
    ) {
      return { system: 'Whole Sign' };
    }
    return { system: 'Placidus' };
  }
  if (declared === undefined) {
    return source === 'swiss-real' ? { system: 'Placidus' } : {};
  }
  return { unsupported: String(declared) };
}

function getHouseAssignmentSource(
  position: PlanetPosition,
  house: number,
  houses: HousePosition[],
): ChartEvidenceSourceRef {
  const sorted = [...houses].sort((a, b) => a.house - b.house);
  const cusp = sorted[house - 1];
  const nextCusp = sorted[house % 12];
  return {
    kind: 'house-assignment',
    path: 'houses',
    planet: position.name,
    longitude: position.longitude,
    house,
    cuspLongitude: Number(cusp.longitude ?? cusp.position),
    nextCuspLongitude: Number(nextCusp.longitude ?? nextCusp.position),
  };
}

function chartReliability(source: ChartCalculationSource): EvidenceReliability {
  if (source === 'swiss-real') return 'high';
  if (source === 'mock-fallback') return 'low';
  return 'unknown';
}

function derivedReliability(source: ChartCalculationSource): EvidenceReliability {
  return source === 'swiss-real' ? 'medium' : chartReliability(source);
}

function stableAspectKey(aspect: Aspect): string {
  const names = [aspect.planet1.name, aspect.planet2.name].sort();
  return `${names[0]}|${names[1]}|${aspect.type}|${aspect.orb ?? 'unknown'}`;
}

function aspectSource(aspect: Aspect): ChartEvidenceSourceRef {
  return {
    kind: 'aspect',
    path: 'aspects',
    planet1: aspect.planet1.name,
    planet1Longitude: aspect.planet1.longitude,
    planet2: aspect.planet2.name,
    planet2Longitude: aspect.planet2.longitude,
    aspect: aspect.type,
    ...(aspect.orb === undefined ? {} : { orb: aspect.orb }),
  };
}

function addCoverage(
  coverage: ChartEvidenceCoverage[],
  field: string,
  status: ChartEvidenceCoverage['status'],
  reason: string,
  recordCounts?: ChartEvidenceCoverage['recordCounts'],
  methodReliability?: EvidenceReliability,
): void {
  coverage.push({
    field,
    status,
    reason,
    ...(recordCounts ? { recordCounts } : {}),
    ...(methodReliability ? { methodReliability } : {}),
  });
}

function addValidatedArrayCoverage(
  coverage: ChartEvidenceCoverage[],
  field: string,
  suppliedCount: number,
  acceptedCount: number,
  provided: boolean,
  source: ChartCalculationSource,
  methodReliability: EvidenceReliability = 'medium',
): void {
  const rejectedCount = suppliedCount - acceptedCount;
  let status: ChartEvidenceCoverage['status'];
  if (!provided) {
    status = 'not-provided';
  } else if (source !== 'swiss-real') {
    status = 'unreliable';
  } else if (suppliedCount === 0) {
    status = 'reported-empty';
  } else if (acceptedCount === 0) {
    status = 'rejected';
  } else if (rejectedCount > 0) {
    status = 'partial';
  } else {
    status = 'available';
  }
  coverage.push({
    field,
    status,
    reason:
      source === 'swiss-real'
        ? `${acceptedCount}/${suppliedCount} records accepted and validated; ${rejectedCount} rejected.`
        : `${acceptedCount}/${suppliedCount} records passed structural validation, but calculation provenance (${source}) is not reliable for these derived facts.`,
    recordCounts: {
      supplied: suppliedCount,
      accepted: acceptedCount,
      rejected: rejectedCount,
      validated: acceptedCount,
    },
    methodReliability,
  });
}

function asOptionalNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function validDignity(dignity: Dignity): boolean {
  return DIGNITY_TYPES.includes(dignity.type) &&
    Number.isFinite(dignity.score) &&
    DIGNITY_SCORES.includes(dignity.score);
}

function patternValidationProblem(
  pattern: AspectPattern,
  positions: Map<string, PlanetPosition>,
  aspects: Aspect[],
): string | null {
  if (!Array.isArray(pattern.planets) || !Number.isFinite(pattern.strength) || pattern.strength < 0 || pattern.strength > 1) {
    return 'Configuration requires a planet list and a strength between 0 and 1.';
  }
  const planets = pattern.planets;
  const uniquePlanets = Array.from(new Set(planets));
  if (uniquePlanets.length !== planets.length || uniquePlanets.some((planet) => !positions.has(planet))) {
    return 'Configuration planet references must be unique and present in valid chart positions.';
  }
  const hasAspect = (left: string, right: string, type: string) =>
    aspects.some(
      (aspect) =>
        aspect.type === type &&
        ((aspect.planet1.name === left && aspect.planet2.name === right) ||
          (aspect.planet1.name === right && aspect.planet2.name === left)),
    );
  const pairs: Array<[string, string]> = [];
  for (let left = 0; left < uniquePlanets.length; left += 1) {
    for (let right = left + 1; right < uniquePlanets.length; right += 1) {
      pairs.push([uniquePlanets[left], uniquePlanets[right]]);
    }
  }
  const count = (type: string) => pairs.filter(([left, right]) => hasAspect(left, right, type)).length;

  switch (pattern.type) {
    case 'Stellium': {
      if (uniquePlanets.length < 3) return 'A stellium requires at least three distinct chart points.';
      const signs = new Set(uniquePlanets.map((planet) => positions.get(planet)!.sign));
      return signs.size === 1 ? null : 'A stellium requires every referenced point to occupy the same sign.';
    }
    case 'Grand Trine':
      return uniquePlanets.length === 3 && count('Trine') === 3
        ? null
        : 'A Grand Trine requires three planets connected by all three validated trines.';
    case 'T-Square': {
      if (uniquePlanets.length !== 3 || !pattern.focalPlanet || !uniquePlanets.includes(pattern.focalPlanet)) {
        return 'A T-Square requires three planets and a focal planet in that set.';
      }
      const opposition = pairs.find(
        ([left, right]) =>
          left !== pattern.focalPlanet &&
          right !== pattern.focalPlanet &&
          hasAspect(left, right, 'Opposition'),
      );
      const focalSquares = uniquePlanets.filter(
        (planet) => planet !== pattern.focalPlanet && hasAspect(pattern.focalPlanet!, planet, 'Square'),
      );
      return opposition && focalSquares.length === 2
        ? null
        : 'A T-Square requires an opposition between the non-focal planets and a square from each to the focal planet.';
    }
    case 'Grand Cross': {
      const oppositions = pairs.filter(([left, right]) => hasAspect(left, right, 'Opposition'));
      const disjointOppositions =
        oppositions.length === 2 &&
        new Set(Array.from(oppositions[0]).concat(oppositions[1])).size === 4;
      return uniquePlanets.length === 4 && disjointOppositions && count('Square') === 4
        ? null
        : 'A Grand Cross requires four planets, two oppositions, and four cross-squares.';
    }
    case 'Kite': {
      if (uniquePlanets.length !== 4 || !pattern.focalPlanet || !uniquePlanets.includes(pattern.focalPlanet)) {
        return 'A Kite requires four planets and a focal planet in that set.';
      }
      const fourth = uniquePlanets.find((planet) => planet !== pattern.focalPlanet);
      const otherTrinePoints = uniquePlanets.filter(
        (planet) =>
          planet !== pattern.focalPlanet &&
          planet !== fourth &&
          hasAspect(pattern.focalPlanet!, planet, 'Trine'),
      );
      return fourth &&
        otherTrinePoints.length === 2 &&
        hasAspect(otherTrinePoints[0], otherTrinePoints[1], 'Trine') &&
        hasAspect(pattern.focalPlanet, fourth, 'Opposition') &&
        otherTrinePoints.every((planet) => hasAspect(fourth, planet, 'Sextile'))
        ? null
        : 'A Kite requires a three-planet Grand Trine, an opposition from its focal vertex, and two sextiles to the fourth planet.';
    }
    case 'Mystic Rectangle': {
      if (uniquePlanets.length !== 4) return 'A Mystic Rectangle requires four distinct planets.';
      const oppositionPairs = pairs.filter(([left, right]) => hasAspect(left, right, 'Opposition'));
      const disjointOppositions = oppositionPairs.some((first, index) =>
        oppositionPairs.slice(index + 1).some(
          (second) => new Set([...first, ...second]).size === 4,
        ),
      );
      return disjointOppositions && count('Sextile') === 2 && count('Trine') === 2
        ? null
        : 'A Mystic Rectangle requires two disjoint oppositions, two trines, and two sextiles.';
    }
    case 'Yod': {
      if (uniquePlanets.length !== 3 || !pattern.focalPlanet || !uniquePlanets.includes(pattern.focalPlanet)) {
        return 'A Yod requires three planets and a focal planet in that set.';
      }
      const base = uniquePlanets.filter((planet) => planet !== pattern.focalPlanet);
      return base.length === 2 &&
        hasAspect(pattern.focalPlanet, base[0], 'Quincunx') &&
        hasAspect(pattern.focalPlanet, base[1], 'Quincunx') &&
        hasAspect(base[0], base[1], 'Sextile')
        ? null
        : 'A Yod requires two quincunxes to its focal planet and a sextile between the base planets.';
    }
    default:
      return `Unsupported configuration type: ${String(pattern.type)}.`;
  }
}

/**
 * Converts only facts already present in a calculated chart into a versioned,
 * traceable packet. It does not calculate placements or generate meanings.
 */
export function extractChartEvidence(chart: BirthChartData): ChartEvidencePacket {
  const source = readChartCalculationSource(chart) ?? 'unknown';
  const birthTimeState = birthTimeStatus(chart);
  const hasBirthTime = birthTimeState === 'available';
  const reliability =
    source === 'swiss-real' && !hasBirthTime ? 'medium' : chartReliability(source);
  const locationStatus = validCoordinates(chart);
  const integrityIssues: ChartEvidenceIntegrityIssue[] = [];
  const coverage: ChartEvidenceCoverage[] = [];
  const records: ChartEvidenceRecord[] = [];
  const buildEvidenceRecord = <Category extends ChartEvidenceCategory>(
    input: RecordInput<Category>,
  ): ChartEvidenceRecordBase<Category> =>
    createRecord({
      ...input,
      calculationReliability: reliability,
    });
  const rawPositions = Array.isArray(chart.positions) ? chart.positions : [];
  const validPositions: PlanetPosition[] = [];

  if (planetAliasesDiffer(chart)) {
    integrityIssues.push({
      code: 'planet-alias-mismatch',
      detail: 'BirthChartData.positions and BirthChartData.planets differ; positions is the extraction source.',
      source: 'positions / planets',
    });
  }
  for (const position of sortPositions(rawPositions)) {
    const problem = positionProblem(position);
    if (problem) {
      integrityIssues.push({
        code: problem.startsWith('Position sign') ? 'inconsistent-position' : 'invalid-position',
        detail: `${position.name}: ${problem}`,
        source: 'positions',
      });
      continue;
    }
    validPositions.push(position);
  }
  const positionNameCounts = new Map<string, number>();
  for (const position of validPositions) {
    positionNameCounts.set(position.name, (positionNameCounts.get(position.name) ?? 0) + 1);
  }
  const duplicateNames = Array.from(positionNameCounts.entries())
    .filter(([, count]) => count > 1)
    .map(([name]) => name)
    .sort();
  for (const name of duplicateNames) {
    integrityIssues.push({
      code: 'duplicate-position',
      detail: `Multiple valid positions are named ${name}; all are excluded as ambiguous.`,
      source: 'positions',
    });
  }
  const positions = validPositions.filter((position) => positionNameCounts.get(position.name) === 1);

  const houses = Array.isArray(chart.houses) ? chart.houses : [];
  const houseSystemSelection = readHouseSystem(chart, source);
  const houseGeometry =
    source === 'swiss-real' &&
    hasBirthTime &&
    locationStatus === 'available' &&
    houseSystemSelection.system &&
    chart.ascendant &&
    chart.mc
      ? validateHouseGeometry(
          houses,
          chart.ascendant.longitude,
          chart.mc.longitude,
          houseSystemSelection.system,
        )
      : undefined;
  const chartAngles = houseGeometry?.valid
    ? [
        { name: 'Ascendant' as const, path: 'ascendant' as const, value: chart.ascendant },
        { name: 'Midheaven' as const, path: 'mc' as const, value: chart.mc },
      ].map((angle) => ({
        ...angle,
        problem: chartAngleProblem(angle.name, angle.value),
      }))
    : [];
  const invalidAngle = chartAngles.find((angle) => angle.problem);
  const hasReliableHouseData =
    source === 'swiss-real' &&
    hasBirthTime &&
    locationStatus === 'available' &&
    houseGeometry?.valid === true &&
    !invalidAngle;
  if (source === 'swiss-real' && hasBirthTime && locationStatus === 'available') {
    if (houseSystemSelection.unsupported) {
      integrityIssues.push({
        code: 'house-geometry-invalid',
        detail: `Unsupported declared house system ${houseSystemSelection.unsupported}.`,
        source: 'houses',
      });
    } else if (houseGeometry && !houseGeometry.valid) {
      integrityIssues.push({
        code: 'house-geometry-invalid',
        detail: houseGeometry.reason ?? 'House cusp geometry is invalid.',
        source: 'houses',
      });
    }
    if (invalidAngle) {
      integrityIssues.push({
        code: 'inconsistent-position',
        detail: `${invalidAngle.name}: ${invalidAngle.problem}`,
        source: invalidAngle.path,
      });
    }
  }
  const houseAssignments = new Map<string, number>();
  const rankedPositions = positions.map((position) => {
    if (!hasReliableHouseData) return { ...position, house: undefined };
    const house = natalHouseOf(position.longitude, houses);
    if (house !== undefined) {
      houseAssignments.set(position.name, house);
      if (position.house !== undefined && position.house !== house) {
        integrityIssues.push({
          code: 'house-assignment-mismatch',
          detail: `${position.name} is labeled house ${position.house}, but the supplied cusps place it in house ${house}; cusp-derived house is used.`,
          source: `positions.${position.name}.house / houses`,
        });
      }
    }
    return { ...position, house };
  });
  const aspectsProvided = Array.isArray(chart.aspects);
  const aspectsInput = aspectsProvided ? chart.aspects : [];
  const positionsByName = new Map(positions.map((position) => [position.name, position]));
  const aspects: Aspect[] = [];
  const seenAspectPairs = new Set<string>();

  for (const aspect of [...aspectsInput].sort((a, b) => stableAspectKey(a).localeCompare(stableAspectKey(b)))) {
    const first = positionsByName.get(aspect.planet1.name);
    const second = positionsByName.get(aspect.planet2.name);
    const expectedAspect =
      first && second ? getMajorNatalAspect(first.longitude, second.longitude) : null;
    const pair = [aspect.planet1.name, aspect.planet2.name].sort().join('|');
    let invalidReason: string | undefined;
    if (
      !first ||
      !second ||
      first.name === second.name ||
      !Number.isFinite(aspect.planet1.longitude) ||
      !Number.isFinite(aspect.planet2.longitude) ||
      Math.abs(first.longitude - aspect.planet1.longitude) > 0.000001 ||
      Math.abs(second.longitude - aspect.planet2.longitude) > 0.000001
    ) {
      invalidReason = 'The aspect endpoints do not match two distinct valid chart positions.';
    } else if (seenAspectPairs.has(pair)) {
      invalidReason = 'The natal aspect calculator emits at most one major aspect per planet pair.';
    } else if (!expectedAspect) {
      invalidReason = 'The supplied planetary positions do not form a supported major natal aspect.';
    } else if (aspect.type !== expectedAspect.type) {
      invalidReason = `The actual positions form ${expectedAspect.type}, not the supplied ${aspect.type}.`;
    } else if (!Number.isFinite(aspect.orb) || aspect.orb! < 0) {
      invalidReason = 'A finite, non-negative orb is required to validate a natal aspect.';
    } else if (Math.abs(aspect.orb! - expectedAspect.orb) > EVIDENCE_COORDINATE_TOLERANCE) {
      invalidReason = `Supplied orb ${aspect.orb}° differs from calculated orb ${expectedAspect.orb}° by more than ${EVIDENCE_COORDINATE_TOLERANCE}°.`;
    } else if (typeof aspect.exact === 'boolean' && aspect.exact !== (expectedAspect.orb < 1)) {
      invalidReason = 'The exact flag does not match the natal engine rule (orb < 1°).';
    }
    if (invalidReason) {
      integrityIssues.push({
        code: 'aspect-invalid',
        detail: `${aspect.planet1.name} ${aspect.type} ${aspect.planet2.name}: ${invalidReason}`,
        source: 'aspects',
      });
      continue;
    }
    seenAspectPairs.add(pair);
    aspects.push(aspect);
  }

  const natalContext = {
    planets: rankedPositions,
    houses: hasReliableHouseData ? houses : [],
    aspects,
    ascendantSign: chartAngles.find((angle) => angle.name === 'Ascendant' && !angle.problem)?.value.sign,
  };
  for (const position of positions) {
    const assignedHouse = houseAssignments.get(position.name);
    const sourceRefs = [positionSource(position, source === 'swiss-real')];
    if (assignedHouse !== undefined) {
      sourceRefs.push(getHouseAssignmentSource(position, assignedHouse, houses));
    }
    const importance = natalImportance(position.name, natalContext);
    const reasonList: EvidenceRankingReason[] = [
      {
        rule: 'baseline',
        detail: 'Uses the shared natal-importance baseline.',
        points: 38,
      },
    ];
    const isRuler =
      source === 'swiss-real' &&
      isChartRuler(
        position.name,
        chartAngles.find((angle) => angle.name === 'Ascendant' && !angle.problem)?.value.sign,
      );
    if (isRuler) {
      reasonList.push({
        rule: 'chart-ruler',
        detail: 'The placement is the traditional ruler of the supplied Ascendant sign.',
        points: 24,
      });
    }
    if (isAngularHouse(assignedHouse)) {
      reasonList.push({
        rule: 'angular-house',
        detail: `The placement is in angular house ${assignedHouse}.`,
        points: 20,
      });
    }
    const aspectCount = countNatalAspects(position.name, aspects);
    if (aspectCount > 0) {
      reasonList.push({
        rule: 'natal-integration',
        detail: `The placement participates in ${aspectCount} supplied aspect(s).`,
        points: Math.min(20, aspectCount * 4),
      });
    }
    if (position.name === 'Sun' || position.name === 'Moon') {
      reasonList.push({
        rule: 'luminary',
        detail: 'The placement is one of the two luminaries.',
        points: 6,
      });
    }
    const rawImportance = reasonList.reduce(
      (total, reason) => total + (reason.points ?? 0),
      0,
    );
    if (rawImportance > importance) {
      reasonList.push({
        rule: 'score-cap',
        detail: 'The shared natal-importance score is capped at 100.',
        points: importance - rawImportance,
      });
    }

    const facts: ChartEvidenceFacts['planetary-placement'] = {
      planet: position.name,
      longitude: position.longitude,
      sign: position.sign,
      degree: position.degree,
      minute: position.minute,
      ...(assignedHouse === undefined ? {} : { house: assignedHouse }),
    };

    if ((PLANETARY_BODIES as readonly string[]).includes(position.name)) {
      records.push(
        buildEvidenceRecord({
          id: `placement:${position.name}`,
          category: 'planetary-placement',
          facts,
          sourceRefs,
          reliability,
          score: importance,
          reasons: reasonList,
        }),
      );
    } else {
      records.push(
        buildEvidenceRecord({
          id: `point:${position.name}`,
          category: 'calculated-point',
          facts: {
            point: position.name,
            longitude: position.longitude,
            sign: position.sign,
            degree: position.degree,
            minute: position.minute,
            ...(assignedHouse === undefined ? {} : { house: assignedHouse }),
          },
          sourceRefs,
          reliability,
          score: importance,
          reasons: reasonList,
        }),
      );
    }

    if (
      source === 'swiss-real' &&
      (PLANETARY_BODIES as readonly string[]).includes(position.name) &&
      position.retrograde === true
    ) {
      records.push(
        buildEvidenceRecord({
          id: `retrograde:${position.name}`,
          category: 'retrograde',
          facts: {
            planet: position.name,
            sign: position.sign,
            degree: position.degree,
            ...(assignedHouse === undefined ? {} : { house: assignedHouse }),
          },
          sourceRefs,
          reliability,
          score: importance,
          reasons: [
            ...reasonList,
            {
              rule: 'retrograde-status',
              detail: 'The Swiss-engine chart explicitly marks this position retrograde.',
            },
          ],
        }),
      );
    }

    const dignities: Dignity[] = Array.isArray(position.dignities) ? position.dignities : [];
    for (const dignity of dignities) {
      if (!validDignity(dignity)) continue;
      records.push(
        buildEvidenceRecord({
          id: `dignity:${position.name}:${dignity.type}`,
          category: 'dignity',
          facts: {
            planet: position.name,
            sign: position.sign,
            degree: position.degree,
            type: dignity.type,
            score: dignity.score,
          },
          sourceRefs: [
            {
              kind: 'dignity',
              path: 'positions.dignities',
              planet: position.name,
              type: dignity.type,
              score: dignity.score,
            },
            sourceRefs[0],
          ],
          reliability: derivedReliability(source),
          methodReliability: 'medium',
          score: 50 + Math.abs(dignity.score) * 5,
          reasons: [
            { rule: 'baseline', detail: 'Dignity records start at 50.', points: 50 },
            {
              rule: 'dignity-score',
              detail: `Uses the supplied dignity score (${dignity.score}) without recalculating it.`,
              points: Math.abs(dignity.score) * 5,
            },
          ],
        }),
      );
    }
  }

  for (const angle of chartAngles) {
    if (angle.problem) continue;
    const sourceRef: ChartEvidenceSourceRef = {
      kind: 'angle',
      path: angle.path,
      name: angle.name,
      longitude: angle.value.longitude,
      sign: angle.value.sign,
      degree: angle.value.degree,
      minute: angle.value.minute,
    };
    records.push(
      buildEvidenceRecord({
        id: `angle:${angle.name.toLowerCase()}`,
        category: 'angle',
        facts: {
          angle: angle.name,
          longitude: angle.value.longitude,
          sign: angle.value.sign,
          degree: angle.value.degree,
          minute: angle.value.minute,
        },
        sourceRefs: [sourceRef],
        reliability,
        score: 90,
        reasons: [
          { rule: 'baseline', detail: 'Primary angle records use a fixed score of 90.', points: 90 },
          {
            rule: 'derived-chart-fact',
            detail: 'This is a primary chart angle calculated from the supplied birth location.',
          },
        ],
      }),
    );
  }

  for (const aspect of aspects) {
    const involvesLuminary = ['Sun', 'Moon'].includes(aspect.planet1.name) ||
      ['Sun', 'Moon'].includes(aspect.planet2.name);
    const orbScore = aspect.orb === undefined ? 50 : 100 - aspect.orb * 8;
    const rawAspectScore = orbScore + (involvesLuminary ? 8 : 0);
    const score = boundedScore(rawAspectScore);
    const sourceRef = aspectSource(aspect);
    const reasons: EvidenceRankingReason[] = [
      aspect.orb === undefined
        ? {
            rule: 'baseline',
            detail: 'Aspect records without an orb use the neutral score of 50.',
            points: 50,
          }
        : {
            rule: 'baseline',
            detail: 'Aspect records start at 100 before orb adjustment.',
            points: 100,
          },
    ];
    if (aspect.orb === undefined) {
      reasons.push({
        rule: 'orb-unavailable',
        detail: 'The supplied aspect has no orb; no precision is inferred.',
      });
    } else {
      reasons.push({
        rule: 'orb-proximity',
        detail: `Orb adjustment is -8 points per supplied degree (${aspect.orb}°).`,
        points: -Math.round(aspect.orb * 8),
      });
    }
    if (involvesLuminary) {
      reasons.push({
        rule: 'luminary-involvement',
        detail: 'The aspect involves the Sun or Moon.',
        points: 8,
      });
    }
    if (score !== rawAspectScore) {
      reasons.push({
        rule: 'score-cap',
        detail: 'Aspect ranking is bounded to the 0–100 scale.',
        points: score - rawAspectScore,
      });
    }
    records.push(
      buildEvidenceRecord({
        id: `aspect:${stableAspectKey(aspect)}`,
        category: 'aspect',
        facts: {
          planet1: aspect.planet1.name,
          planet2: aspect.planet2.name,
          type: aspect.type,
          ...(asOptionalNumber(aspect.orb) === undefined ? {} : { orb: aspect.orb }),
          ...(typeof aspect.exact === 'boolean' ? { exact: aspect.exact } : {}),
          ...(typeof aspect.applying === 'boolean' ? { applying: aspect.applying } : {}),
          ...(typeof aspect.separating === 'boolean' ? { separating: aspect.separating } : {}),
          ...(aspect.influence ? { influence: aspect.influence } : {}),
        },
        sourceRefs: [sourceRef],
        reliability,
        score,
        reasons,
      }),
    );
  }

  const expectedBodies = PLANETARY_BODIES.length;
  const countedBodies = positions.filter((position) =>
    (PLANETARY_BODIES as readonly string[]).includes(position.name),
  );
  const elementCounts: Record<Element, number> = { Fire: 0, Earth: 0, Air: 0, Water: 0 };
  const modalityCounts: Record<Modality, number> = { Cardinal: 0, Fixed: 0, Mutable: 0 };
  for (const position of countedBodies) {
    const element = ELEMENT_BY_SIGN[position.sign];
    const modality = MODALITY_BY_SIGN[position.sign];
    if (element) elementCounts[element] += 1;
    if (modality) modalityCounts[modality] += 1;
  }
  const elementTies = ELEMENTS.filter((element) => elementCounts[element] === Math.max(...ELEMENTS.map((item) => elementCounts[item])));
  const modalityTies = MODALITIES.filter((modality) => modalityCounts[modality] === Math.max(...MODALITIES.map((item) => modalityCounts[item])));
  const elementGap = Math.max(...ELEMENTS.map((element) => elementCounts[element])) -
    [...ELEMENTS.map((element) => elementCounts[element])].sort((a, b) => b - a)[1];
  const modalityGap = Math.max(...MODALITIES.map((modality) => modalityCounts[modality])) -
    [...MODALITIES.map((modality) => modalityCounts[modality])].sort((a, b) => b - a)[1];
  const completeDistribution = countedBodies.length === expectedBodies;
  const distributionSources = countedBodies.map((position) => positionSource(position, false));
  const distributionReasons = (gap: number, label: string, sampleSize: number): EvidenceRankingReason[] => [
    { rule: 'baseline', detail: 'Distribution records start at 50.', points: 50 },
    {
      rule: 'distribution-separation',
      detail: `${label} adds 50 × (top-count gap ${gap} / sample size ${sampleSize}).`,
      points: (gap / Math.max(1, sampleSize)) * 50,
    },
  ];

  if (countedBodies.length > 0) {
    records.push(
      buildEvidenceRecord({
        id: 'distribution:element',
        category: 'element-distribution',
        facts: {
          counts: elementCounts,
          sampleSize: countedBodies.length,
          expectedSampleSize: expectedBodies,
          complete: completeDistribution,
          tiedForHighest: elementTies,
        },
        sourceRefs: distributionSources,
        reliability: derivedReliability(source),
        methodReliability: 'medium',
        score: 50 + (elementGap / Math.max(1, countedBodies.length)) * 50,
        reasons: distributionReasons(elementGap, 'Element distribution', countedBodies.length),
      }),
      buildEvidenceRecord({
        id: 'distribution:modality',
        category: 'modality-distribution',
        facts: {
          counts: modalityCounts,
          sampleSize: countedBodies.length,
          expectedSampleSize: expectedBodies,
          complete: completeDistribution,
          tiedForHighest: modalityTies,
        },
        sourceRefs: distributionSources,
        reliability: derivedReliability(source),
        score: 50 + (modalityGap / Math.max(1, countedBodies.length)) * 50,
        reasons: distributionReasons(modalityGap, 'Modality distribution', countedBodies.length),
      }),
    );
  }

  const angularPlacements = hasReliableHouseData
    ? rankedPositions
        .filter((position) => isAngularHouse(position.house))
        .map((position) => ({ planet: position.name, house: position.house! }))
        .sort((a, b) => a.planet.localeCompare(b.planet))
    : [];
  if (angularPlacements.length > 0) {
    records.push(
      buildEvidenceRecord({
        id: 'emphasis:angular-houses',
        category: 'angular-emphasis',
        facts: { placements: angularPlacements },
        sourceRefs: angularPlacements.flatMap((placement) => {
          const position = positionsByName.get(placement.planet);
          return position
            ? [positionSource(position, false), getHouseAssignmentSource(position, placement.house, houses)]
            : [];
        }),
        reliability,
        score: 50 + angularPlacements.length * 10,
        reasons: [
          { rule: 'baseline', detail: 'Angular-emphasis records start at 50.', points: 50 },
          {
            rule: 'angular-count',
            detail: `Adds 10 points per supplied placement in houses 1, 4, 7, or 10 (${angularPlacements.length}).`,
            points: angularPlacements.length * 10,
          },
          ...(angularPlacements.length > 5
            ? [
                {
                  rule: 'score-cap' as const,
                  detail: 'Angular-emphasis ranking is capped at 100.',
                  points: 100 - (50 + angularPlacements.length * 10),
                },
              ]
            : []),
        ],
      }),
    );
  }

  const patternsProvided = Array.isArray(chart.aspectPatterns);
  const patterns = patternsProvided ? chart.aspectPatterns : [];
  let acceptedPatternCount = 0;
  for (const pattern of [...patterns].sort(
    (a, b) =>
      (b?.strength ?? -1) - (a?.strength ?? -1) ||
      String(a?.type ?? '').localeCompare(String(b?.type ?? '')) ||
      [...(a?.planets ?? [])].sort().join('|').localeCompare([...(b?.planets ?? [])].sort().join('|')),
  )) {
    const validationProblem = patternValidationProblem(pattern, positionsByName, aspects);
    if (validationProblem) {
      integrityIssues.push({
        code: 'configuration-invalid',
        detail: `${String(pattern.type)}: ${validationProblem}`,
        source: 'aspectPatterns',
      });
      continue;
    }
    const planets = [...pattern.planets].sort();
    const contributingPositions = planets.map((name) => positionsByName.get(name)!);
    const patternRef: ChartEvidenceSourceRef = {
      kind: 'configuration',
      path: 'aspectPatterns',
      type: pattern.type,
      planets,
      strength: pattern.strength,
    };
    records.push(
      buildEvidenceRecord({
        id: `configuration:${pattern.type}:${planets.join('|')}`,
        category: 'configuration',
        facts: {
          type: pattern.type,
          planets,
          ...(pattern.focalPlanet ? { focalPlanet: pattern.focalPlanet } : {}),
          strength: pattern.strength,
          quality: pattern.quality,
          verification: 'verified',
        },
        sourceRefs: [
          patternRef,
          ...contributingPositions.map((position) =>
            positionSource(position, source === 'swiss-real'),
          ),
          ...aspects
            .filter(
              (aspect) =>
                planets.includes(aspect.planet1.name) && planets.includes(aspect.planet2.name),
            )
            .map(aspectSource),
        ],
        reliability: derivedReliability(source),
        methodReliability: 'medium',
        score: pattern.strength * 100,
        reasons: [
          {
            rule: 'configuration-strength',
            detail: `Configuration topology verified against ${aspects.length} validated natal aspects; supplied detector strength is ${pattern.strength}.`,
            points: pattern.strength * 100,
          },
        ],
      }),
    );
    acceptedPatternCount += 1;
  }

  const midpoints = Array.isArray(chart.midpoints) ? chart.midpoints : [];
  const midpointsProvided = Array.isArray(chart.midpoints);
  let acceptedMidpointCount = 0;
  for (const midpoint of [...midpoints].sort(
    (a, b) =>
      String(a?.point1 ?? '').localeCompare(String(b?.point1 ?? '')) ||
      String(a?.point2 ?? '').localeCompare(String(b?.point2 ?? '')),
  )) {
    const midpointPositionValid =
      Number.isFinite(midpoint.position) &&
      midpoint.position >= 0 &&
      midpoint.position < 360 &&
      coordinateProblem(midpoint.position, midpoint.sign, midpoint.degree, midpoint.minute) === null;
    const firstPoint = positionsByName.get(midpoint.point1);
    const secondPoint = positionsByName.get(midpoint.point2);
    if (
      !midpointPositionValid ||
      !Array.isArray(midpoint.planetAspects) ||
      !firstPoint ||
      !secondPoint ||
      midpoint.point1 === midpoint.point2 ||
      circularDistance(firstPoint.longitude, secondPoint.longitude) >=
        180 - EVIDENCE_COORDINATE_TOLERANCE ||
      circularDistance(
        midpoint.position,
        circularMidpoint(firstPoint.longitude, secondPoint.longitude),
      ) > EVIDENCE_COORDINATE_TOLERANCE
    ) {
      integrityIssues.push({
        code: 'midpoint-invalid',
        detail: `Midpoint ${midpoint.point1}/${midpoint.point2} has invalid coordinates, constituents, ambiguous antipodal inputs, or does not match the shortest-arc midpoint.`,
        source: 'midpoints',
      });
      continue;
    }
    const midpointAspects: typeof midpoint.planetAspects = [];
    let midpointAspectProblem: string | undefined;
    const seenMidpointAspectPlanets = new Set<string>();
    for (const midpointAspect of Array.isArray(midpoint.planetAspects)
      ? midpoint.planetAspects
      : []) {
      const associatedPlanet = positionsByName.get(midpointAspect.planet);
      const calculated = associatedPlanet
        ? getAspect(midpoint.position, associatedPlanet.longitude, 3)
        : null;
      if (
        !associatedPlanet ||
        midpointAspect.planet === midpoint.point1 ||
        midpointAspect.planet === midpoint.point2 ||
        seenMidpointAspectPlanets.has(midpointAspect.planet) ||
        !Number.isFinite(midpointAspect.orb) ||
        midpointAspect.orb < 0 ||
        !calculated ||
        midpointAspect.aspect !== calculated.type ||
        Math.abs(midpointAspect.orb - calculated.difference) > EVIDENCE_COORDINATE_TOLERANCE ||
        midpointAspect.influence !== getAspectInfluence(calculated.type)
      ) {
        midpointAspectProblem = `Associated aspect to ${midpointAspect.planet} is unsupported or inconsistent with midpoint geometry.`;
        break;
      }
      seenMidpointAspectPlanets.add(midpointAspect.planet);
      midpointAspects.push(midpointAspect);
    }
    if (midpointAspectProblem) {
      integrityIssues.push({
        code: 'midpoint-aspect-invalid',
        detail: `Midpoint ${midpoint.point1}/${midpoint.point2}: ${midpointAspectProblem}`,
        source: 'midpoints.planetAspects',
      });
      continue;
    }
    records.push(
      buildEvidenceRecord({
        id: `midpoint:${midpoint.point1}:${midpoint.point2}`,
        category: 'midpoint',
        facts: {
          point1: midpoint.point1,
          point2: midpoint.point2,
          position: midpoint.position,
          sign: midpoint.sign,
          degree: midpoint.degree,
          minute: midpoint.minute,
          aspects: midpointAspects
            .map(({ planet, aspect, orb, influence }) => ({ planet, aspect, orb, influence }))
            .sort((a, b) => a.planet.localeCompare(b.planet) || a.aspect.localeCompare(b.aspect)),
        },
        sourceRefs: [
          {
            kind: 'midpoint',
            path: 'midpoints',
            point1: midpoint.point1,
            point2: midpoint.point2,
            position: midpoint.position,
          },
          positionSource(firstPoint, source === 'swiss-real'),
          positionSource(secondPoint, source === 'swiss-real'),
          ...midpointAspects.map((midpointAspect) => ({
            kind: 'midpoint-aspect' as const,
            path: 'midpoints.planetAspects' as const,
            point1: midpoint.point1,
            point2: midpoint.point2,
            midpointPosition: midpoint.position,
            planet: midpointAspect.planet,
            planetLongitude: positionsByName.get(midpointAspect.planet)!.longitude,
            aspect: midpointAspect.aspect,
            orb: midpointAspect.orb,
          })),
        ],
        reliability: derivedReliability(source),
        methodReliability: 'high',
        score: 55,
        reasons: [
          {
            rule: 'baseline',
            detail: 'Supplied midpoint records use a fixed supporting score of 55; no midpoint is recalculated.',
            points: 55,
          },
        ],
      }),
    );
    acceptedMidpointCount += 1;
  }

  const fixedStars = Array.isArray(chart.fixedStars) ? chart.fixedStars : [];
  const fixedStarsProvided = Array.isArray(chart.fixedStars);
  let acceptedFixedStarCount = 0;
  for (const star of [...fixedStars].sort((a, b) => a.name.localeCompare(b.name))) {
    const definition = getFixedStarDefinition(star.name);
    const starAspect = star.aspect;
    const starDifference = asOptionalNumber(starAspect?.difference);
    const associatedPlanet = starAspect?.planet
      ? positionsByName.get(starAspect.planet)
      : undefined;
    if (
      !definition ||
      !Number.isFinite(star.position) ||
      star.position < 0 ||
      star.position >= 360 ||
      circularDistance(star.position, definition.longitude) > EVIDENCE_COORDINATE_TOLERANCE ||
      !Number.isFinite(star.magnitude) ||
      Math.abs(star.magnitude - definition.magnitude) > EVIDENCE_COORDINATE_TOLERANCE ||
      star.constellation !== definition.constellation ||
      !Array.isArray(star.nature) ||
      [...star.nature].sort().join('|') !== [...definition.nature].sort().join('|') ||
      !Number.isFinite(star.orb) ||
      Math.abs(star.orb - definition.orb) > EVIDENCE_COORDINATE_TOLERANCE ||
      !starAspect ||
      !associatedPlanet ||
      !Number.isFinite(starAspect.planetPosition) ||
      Math.abs(associatedPlanet.longitude - starAspect.planetPosition) >
        EVIDENCE_COORDINATE_TOLERANCE ||
      starDifference === undefined ||
      starDifference < 0 ||
      starDifference > definition.orb ||
      Math.abs(
        starDifference - circularDistance(associatedPlanet.longitude, definition.longitude),
      ) > EVIDENCE_COORDINATE_TOLERANCE ||
      starAspect.type !== getFixedStarAspectType(starDifference) ||
      typeof starAspect.influence !== 'string' ||
      starAspect.influence.length === 0
    ) {
      integrityIssues.push({
        code: 'fixed-star-association-invalid',
        detail: `${star.name} has an unknown/inconsistent catalogue record or its claimed planetary association does not match the actual angular separation and source orb.`,
        source: 'fixedStars',
      });
      continue;
    }
    const fixedStarRef: ChartEvidenceSourceRef = {
      kind: 'fixed-star',
      path: 'fixedStars',
      name: star.name,
      position: star.position,
      ...(starAspect?.planet ? { planet: starAspect.planet } : {}),
      ...(starDifference === undefined ? {} : { difference: starDifference }),
    };
    records.push(
      buildEvidenceRecord({
        id: `fixed-star:${star.name}:${star.aspect?.planet ?? 'unmatched'}`,
        category: 'fixed-star',
        facts: {
          star: star.name,
          position: star.position,
          constellation: star.constellation,
          magnitude: star.magnitude,
          nature: [...star.nature].sort(),
          ...(starAspect?.planet ? { planet: starAspect.planet } : {}),
          ...(starDifference === undefined ? {} : { difference: starDifference }),
          ...(starAspect?.type ? { aspectType: starAspect.type } : {}),
        },
        sourceRefs: [
          fixedStarRef,
          ...(associatedPlanet ? [positionSource(associatedPlanet, source === 'swiss-real')] : []),
        ],
        reliability: derivedReliability(source),
        methodReliability: 'medium',
        score:
          starAspect && starDifference !== undefined
            ? 75 - starDifference * 8
            : 50,
        reasons:
          starAspect && starDifference !== undefined
            ? [
                { rule: 'baseline', detail: 'Fixed-star records start at 75.', points: 75 },
                {
                  rule: 'derived-chart-fact',
                  detail: `Subtracts 8 points per supplied separation degree (${starDifference}°); no interpretation is generated.`,
                  points: -starDifference * 8,
                },
              ]
            : [
                {
                  rule: 'baseline',
                  detail: 'Fixed-star records without a supplied association use the neutral score of 50.',
                  points: 50,
                },
              ],
      }),
    );
    acceptedFixedStarCount += 1;
  }

  const karmic = Array.isArray(chart.karmic) ? chart.karmic : [];
  const karmicProvided = Array.isArray(chart.karmic);
  let acceptedKarmicCount = 0;
  const supportedKarmicPoints = [
    'North Node',
    'South Node',
    'Chiron',
    'Lilith',
    'Vertex',
    'Part of Fortune',
  ];
  for (const indicator of [...karmic].sort((a, b) => a.type.localeCompare(b.type))) {
    const associatedPoint = positionsByName.get(indicator.type);
    const derivedHouse =
      hasReliableHouseData ? natalHouseOf(indicator.position, houses) : undefined;
    if (
      !supportedKarmicPoints.includes(indicator.type) ||
      !Number.isFinite(indicator.position) ||
      indicator.position < 0 ||
      indicator.position >= 360 ||
      !zodiacCoordinates(indicator.position) ||
      zodiacCoordinates(indicator.position)?.sign !== indicator.sign ||
      !Number.isInteger(indicator.house) ||
      indicator.house < 1 ||
      indicator.house > 12 ||
      derivedHouse === undefined ||
      indicator.house !== derivedHouse ||
      !associatedPoint ||
      !Array.isArray(indicator.aspects) ||
      circularDistance(associatedPoint.longitude, indicator.position) >
        EVIDENCE_COORDINATE_TOLERANCE ||
      associatedPoint.sign !== indicator.sign
    ) {
      integrityIssues.push({
        code: 'karmic-invalid',
        detail: `${indicator.type} has an invalid point, sign, house number, house assignment, or chart-position reference.`,
        source: 'karmic',
      });
      continue;
    }
    let karmicAspectProblem: string | undefined;
    const karmicAspects: typeof indicator.aspects = [];
    const seenKarmicAspectKeys = new Set<string>();
    for (const karmicAspect of Array.isArray(indicator.aspects) ? indicator.aspects : []) {
      const actual = aspects.find(
        (aspect) =>
          ((aspect.planet1.name === indicator.type &&
            aspect.planet2.name === karmicAspect.planet) ||
            (aspect.planet2.name === indicator.type &&
              aspect.planet1.name === karmicAspect.planet)) &&
          aspect.type === karmicAspect.aspect,
      );
      const key = `${karmicAspect.planet}|${karmicAspect.aspect}`;
      if (
        !actual ||
        seenKarmicAspectKeys.has(key) ||
        !Number.isFinite(karmicAspect.orb) ||
        Math.abs(karmicAspect.orb - (actual.orb ?? 0)) > EVIDENCE_COORDINATE_TOLERANCE
      ) {
        karmicAspectProblem = `Associated ${karmicAspect.aspect} to ${karmicAspect.planet} is absent from the validated natal aspect graph or has a different orb.`;
        break;
      }
      seenKarmicAspectKeys.add(key);
      karmicAspects.push(karmicAspect);
    }
    if (karmicAspectProblem) {
      integrityIssues.push({
        code: 'karmic-aspect-invalid',
        detail: `${indicator.type}: ${karmicAspectProblem}`,
        source: 'karmic.aspects',
      });
      continue;
    }
    records.push(
      buildEvidenceRecord({
        id: `karmic:${indicator.type}`,
        category: 'karmic-indicator',
        facts: {
          type: indicator.type,
          position: indicator.position,
          sign: indicator.sign,
          house: indicator.house,
          aspects: karmicAspects
            .map(({ planet, aspect, orb }) => ({ planet, aspect, orb }))
            .sort((a, b) => a.planet.localeCompare(b.planet) || a.aspect.localeCompare(b.aspect)),
        },
        sourceRefs: [
          {
            kind: 'karmic-indicator',
            path: 'karmic',
            type: indicator.type,
            position: indicator.position,
            sign: indicator.sign,
            house: indicator.house,
          },
          positionSource(associatedPoint, source === 'swiss-real'),
          ...karmicAspects.map((karmicAspect) =>
            aspectSource(
              aspects.find(
                (aspect) =>
                  ((aspect.planet1.name === indicator.type &&
                    aspect.planet2.name === karmicAspect.planet) ||
                    (aspect.planet2.name === indicator.type &&
                      aspect.planet1.name === karmicAspect.planet)) &&
                  aspect.type === karmicAspect.aspect,
              )!,
            ),
          ),
        ],
        reliability: derivedReliability(source),
        methodReliability: 'medium',
        score: 60,
        reasons: [
          {
            rule: 'baseline',
            detail: 'Supplied node/point records use a fixed supporting score of 60; narrative and lessons are omitted.',
            points: 60,
          },
        ],
      }),
    );
    acceptedKarmicCount += 1;
  }

  const expectedMissingBodies = PLANETARY_BODIES.filter(
    (name) => !countedBodies.some((position) => position.name === name),
  );
  const acceptedPositionCount = positions.length;
  const rejectedPositionCount = rawPositions.length - acceptedPositionCount;
  addCoverage(
    coverage,
    'planetary-positions',
    source !== 'swiss-real'
      ? 'unreliable'
      : countedBodies.length === expectedBodies
        ? 'available'
        : countedBodies.length
          ? 'partial'
          : 'not-provided',
    source !== 'swiss-real'
      ? `Observed ${countedBodies.length}/${expectedBodies} standard planetary bodies, but chart provenance (${source}) is not reliable.`
      : expectedMissingBodies.length
        ? `Observed ${countedBodies.length}/${expectedBodies} standard planetary bodies; missing: ${expectedMissingBodies.join(', ')}.`
        : `All ${expectedBodies} standard planetary bodies are present.`,
    {
      supplied: rawPositions.length,
      accepted: acceptedPositionCount,
      rejected: rejectedPositionCount,
      validated: acceptedPositionCount,
    },
    'high',
  );
  if (locationStatus !== 'available') {
    addCoverage(
      coverage,
      'birth-location',
      locationStatus === 'missing' ? 'not-provided' : 'partial',
      locationStatus === 'missing'
        ? 'Birth coordinates were not supplied.'
        : 'Birth coordinates are outside valid latitude/longitude ranges.',
    );
  }
  if (birthTimeState !== 'available') {
    addCoverage(
      coverage,
      'birth-time',
      birthTimeState === 'missing' ? 'not-provided' : 'partial',
      birthTimeState === 'missing' ? 'Birth time was not supplied.' : 'Birth time is not a valid 24-hour time.',
    );
  } else {
    addCoverage(coverage, 'birth-time', 'available', 'Birth time was supplied.');
  }
  if (source !== 'swiss-real') {
    addCoverage(
      coverage,
      'houses-and-angles',
      'unreliable',
      source === 'mock-fallback'
        ? 'Fallback house cusps and angles use simplified calculations and are not treated as natal evidence.'
        : 'Calculation provenance is unknown; house and angle data are not treated as reliable.',
      {
        supplied: houses.length,
        accepted: 0,
        rejected: 0,
        validated: 0,
      },
      'low',
    );
  } else if (locationStatus !== 'available') {
    addCoverage(
      coverage,
      'houses-and-angles',
      locationStatus === 'missing' ? 'not-provided' : 'partial',
      'Reliable houses and angles require valid birth coordinates.',
      { supplied: houses.length, accepted: 0, rejected: 0, validated: 0 },
      'high',
    );
  } else if (!hasBirthTime) {
    addCoverage(
      coverage,
      'houses-and-angles',
      'partial',
      'Birth time is missing; the current engine uses noon for planetary positions but midnight for houses and angles.',
      { supplied: houses.length, accepted: 0, rejected: 0, validated: 0 },
      'high',
    );
  } else if (!houseSystemSelection.system) {
    const status = houses.length > 0 ? 'rejected' : 'not-provided';
    addCoverage(
      coverage,
      'houses-and-angles',
      status,
      `The declared house system ${houseSystemSelection.unsupported} is unsupported.`,
      { supplied: houses.length, accepted: 0, rejected: houses.length, validated: 0 },
      'medium',
    );
  } else if (houses.length === 0 && !chart.ascendant && !chart.mc) {
    addCoverage(
      coverage,
      'houses-and-angles',
      'not-provided',
      'No house cusps or chart angles were supplied.',
      { supplied: 0, accepted: 0, rejected: 0, validated: 0 },
      'high',
    );
  } else if (!houseGeometry?.valid || !hasReliableHouseData) {
    addCoverage(
      coverage,
      'houses-and-angles',
      'rejected',
      houseGeometry?.reason ?? 'House cusps and angles failed geometry or coordinate validation.',
      { supplied: houses.length, accepted: 0, rejected: houses.length, validated: 0 },
      'medium',
    );
  } else {
    addCoverage(
      coverage,
      'houses-and-angles',
      'available',
      `Twelve coherent ${houseGeometry.system} cusps and matching angles are present.`,
      { supplied: houses.length, accepted: houses.length, rejected: 0, validated: houses.length },
      'high',
    );
  }

  addValidatedArrayCoverage(
    coverage,
    'aspects',
    aspectsInput.length,
    aspects.length,
    aspectsProvided,
    source,
    'high',
  );
  addValidatedArrayCoverage(
    coverage,
    'aspect-patterns',
    patterns.length,
    acceptedPatternCount,
    patternsProvided,
    source,
    'medium',
  );
  addValidatedArrayCoverage(
    coverage,
    'midpoints',
    midpoints.length,
    acceptedMidpointCount,
    midpointsProvided,
    source,
    'high',
  );
  addValidatedArrayCoverage(
    coverage,
    'fixed-stars',
    fixedStars.length,
    acceptedFixedStarCount,
    fixedStarsProvided,
    source,
    'medium',
  );
  addValidatedArrayCoverage(
    coverage,
    'karmic-indicators',
    karmic.length,
    acceptedKarmicCount,
    karmicProvided,
    source,
    'medium',
  );

  const suppliedAspectDynamics = aspects.filter(
    (aspect) => typeof aspect.applying === 'boolean' || typeof aspect.separating === 'boolean',
  ).length;
  addCoverage(
    coverage,
    'aspect-applying-separating',
    suppliedAspectDynamics === 0
      ? 'not-provided'
      : suppliedAspectDynamics === aspects.length
        ? 'available'
        : 'partial',
    suppliedAspectDynamics
      ? `${suppliedAspectDynamics}/${aspects.length} supplied aspects include applying/separating status.`
      : 'The chart provides no applying/separating status; none is inferred.',
  );

  const dignityRecords = positions.flatMap((position) =>
    (Array.isArray(position.dignities) ? position.dignities : []).map((dignity) => ({
      position,
      dignity,
    })),
  );
  const acceptedDignityRecords = dignityRecords.filter(
    ({ dignity }) => validDignity(dignity),
  );
  for (const { position, dignity } of dignityRecords) {
    if (!validDignity(dignity)) {
      integrityIssues.push({
        code: 'dignity-invalid',
        detail: `${position.name} has an unsupported dignity type or score.`,
        source: 'positions.dignities',
      });
    }
  }
  addValidatedArrayCoverage(
    coverage,
    'dignities',
    dignityRecords.length,
    acceptedDignityRecords.length,
    positions.some((position) => Array.isArray(position.dignities)),
    source,
    'medium',
  );

  const retrogradeValues = positions.filter(
    (position) => (PLANETARY_BODIES as readonly string[]).includes(position.name),
  );
  if (source === 'mock-fallback') {
    addCoverage(coverage, 'retrograde', 'unreliable', 'The fallback engine randomizes retrograde flags; they are excluded.');
  } else if (source !== 'swiss-real') {
    addCoverage(coverage, 'retrograde', 'unreliable', 'Unknown provenance prevents trusting retrograde flags.');
  } else if (
    retrogradeValues.length > 0 &&
    retrogradeValues.every((position) => typeof position.retrograde === 'boolean')
  ) {
    addCoverage(coverage, 'retrograde', 'available', 'Retrograde flags are supplied by the Swiss engine.');
  } else {
    addCoverage(
      coverage,
      'retrograde',
      retrogradeValues.length ? 'partial' : 'not-provided',
      retrogradeValues.length
        ? 'Some planetary retrograde flags are absent.'
        : 'No planetary retrograde flags were supplied.',
    );
  }

  for (const point of ['North Node', 'South Node', 'Chiron', 'Lilith', 'Vertex', 'Part of Fortune']) {
    const present = positions.some((position) => position.name === point);
    addCoverage(
      coverage,
      `points.${point.toLowerCase().replaceAll(' ', '-')}`,
      present ? 'available' : 'not-provided',
      present ? `${point} is explicitly present in planetary positions.` : `${point} was not calculated or supplied.`,
    );
  }
  addCoverage(
    coverage,
    'progressions',
    'excluded',
    'Progressions are temporal rather than natal evidence; the current helper uses linear mean-speed approximations.',
  );
  addCoverage(coverage, 'dispositors', 'not-provided', 'No dispositorship chains are calculated or supplied.');

  records.sort(
    (a, b) =>
      b.ranking.score - a.ranking.score ||
      a.category.localeCompare(b.category) ||
      a.id.localeCompare(b.id),
  );
  coverage.sort((a, b) => a.field.localeCompare(b.field));
  integrityIssues.sort(
    (a, b) =>
      a.code.localeCompare(b.code) ||
      (a.source ?? '').localeCompare(b.source ?? '') ||
      a.detail.localeCompare(b.detail),
  );

  const packet: ChartEvidencePacket = {
    versions: {
      schema: CHART_EVIDENCE_SCHEMA_VERSION,
      engine: CHART_EVIDENCE_ENGINE_VERSION,
      rankingModel: CHART_EVIDENCE_RANKING_MODEL,
    },
    rankingSemantics: 'Heuristic chart salience; not psychological certainty.',
    provenance: {
      calculationSource: source,
      reliability,
      birthDate: chart.birthData?.birthDate ?? '',
      hasBirthTime,
      birthTimeStatus: birthTimeState,
      locationStatus,
      ...(typeof chart.metadata?.ephemeris === 'string'
        ? { ephemeris: chart.metadata.ephemeris }
        : {}),
    },
    evidence: records,
    coverage,
    integrityIssues,
  };
  return packet;
}
