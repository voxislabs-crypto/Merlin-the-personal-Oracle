import { calculateBirthChart as calculateSwissBirthChart } from '@/lib/engine';
import { calculateBirthChart as calculateFallbackBirthChart } from '@/lib/engine-fallback';
import { extractChartEvidence } from '@/lib/astrology/chart-evidence';
import { synthesizeNatalChart } from '@/lib/astrology/natal-synthesis';
import { getFixedStarAspectType, getFixedStarDefinition } from '@/lib/astrology/advanced';
import {
  circularMidpoint,
  getMajorNatalAspect,
  kiteTopologyProblem,
  mysticRectangleTopologyProblem,
  zodiacCoordinates,
  type AspectPresence,
} from '@/lib/astrology/chart-evidence-validation';
import type {
  Aspect,
  AspectPattern,
  BirthChartData,
  FixedStar,
  HousePosition,
  KarmicIndicator,
  Midpoint,
  PlanetPosition,
} from '@/types/astrology';
import type { ChartEvidenceRecord } from '@/types/chart-evidence';

const SWISS_FIXTURES = {
  norfolk: {
    birthDate: '1983-08-14',
    birthTime: '16:21',
    latitude: 36.8468,
    longitude: -76.2855,
  },
  sameSkyDifferentLocation: {
    birthDate: '1983-08-14',
    birthTime: '16:21',
    latitude: 47.6062,
    longitude: -122.3321,
  },
  contrasting: {
    birthDate: '1990-02-19',
    birthTime: '08:15',
    latitude: 51.5074,
    longitude: -0.1278,
  },
} as const;

function calculateSwissFixture(fixture: (typeof SWISS_FIXTURES)[keyof typeof SWISS_FIXTURES]) {
  return calculateSwissBirthChart(
    fixture.birthDate,
    fixture.birthTime,
    fixture.latitude,
    fixture.longitude,
    {
      includePatterns: true,
      includeMidpoints: true,
      includeFixedStars: true,
      includeKarmic: true,
      includeProgressed: false,
      includeElectional: false,
      includeTransits: false,
    },
  );
}

function recordById(packet: ReturnType<typeof extractChartEvidence>, id: string): ChartEvidenceRecord | undefined {
  return packet.evidence.find((record) => record.id === id);
}

function positionAt(name: string, longitude: number): PlanetPosition {
  const coordinates = zodiacCoordinates(longitude);
  if (!coordinates) throw new Error(`Invalid fixture longitude ${longitude}.`);
  return {
    name,
    longitude,
    latitude: 0,
    distance: 1,
    ...coordinates,
  };
}

function aspectsFor(positions: PlanetPosition[]): Aspect[] {
  const aspects: Aspect[] = [];
  for (let left = 0; left < positions.length; left += 1) {
    for (let right = left + 1; right < positions.length; right += 1) {
      const first = positions[left];
      const second = positions[right];
      const aspect = getMajorNatalAspect(first.longitude, second.longitude);
      if (!aspect) continue;
      aspects.push({
        planet1: { name: first.name, longitude: first.longitude },
        planet2: { name: second.name, longitude: second.longitude },
        type: aspect.type,
        orb: aspect.orb,
        exact: aspect.orb < 1,
      });
    }
  }
  return aspects;
}

function chartWithFacts(
  chart: BirthChartData,
  positions: PlanetPosition[],
  additions: Partial<Pick<BirthChartData, 'aspects' | 'aspectPatterns' | 'midpoints' | 'fixedStars' | 'karmic'>> = {},
): BirthChartData {
  return {
    ...chart,
    positions,
    planets: positions,
    aspects: additions.aspects ?? aspectsFor(positions),
    aspectPatterns: additions.aspectPatterns ?? [],
    midpoints: additions.midpoints ?? [],
    fixedStars: additions.fixedStars ?? [],
    karmic: additions.karmic ?? [],
  };
}

function patternFor(
  type: AspectPattern['type'],
  planets: string[],
  focalPlanet?: string,
): AspectPattern {
  return {
    type,
    planets,
    description: 'fixture',
    strength: 0.8,
    quality: 'complex',
    ...(focalPlanet ? { focalPlanet } : {}),
  };
}

function permutations<T>(items: T[]): T[][] {
  if (items.length <= 1) return [items];
  return items.flatMap((item, index) =>
    permutations([...items.slice(0, index), ...items.slice(index + 1)]).map((rest) => [
      item,
      ...rest,
    ]),
  );
}

function aspectConnects(aspect: Aspect, left: string, right: string): boolean {
  return (
    (aspect.planet1.name === left && aspect.planet2.name === right) ||
    (aspect.planet1.name === right && aspect.planet2.name === left)
  );
}

function aspectPresence(edges: Array<[string, string, string]>): AspectPresence {
  const keys = new Set(
    edges.map(([left, right, type]) => `${[left, right].sort().join('|')}|${type}`),
  );
  return (left, right, type) => keys.has(`${[left, right].sort().join('|')}|${type}`);
}

function houseCusps(startLongitude: number): HousePosition[] {
  return Array.from({ length: 12 }, (_, index) => {
    const longitude = ((startLongitude + index * 30) % 360 + 360) % 360;
    return {
      house: index + 1,
      longitude,
      position: longitude,
      ...zodiacCoordinates(longitude)!,
    };
  });
}

function chartWithHouseSystem(
  chart: BirthChartData,
  system: 'Placidus' | 'Whole Sign' | 'Equal',
  cusps: HousePosition[],
  ascendantLongitude: number,
  mcLongitude: number,
): BirthChartData {
  const metadata = { ...chart.metadata, houseSystem: system };
  return Object.assign({}, chart, {
    metadata,
    houses: cusps,
    ascendant: { longitude: ascendantLongitude, ...zodiacCoordinates(ascendantLongitude)! },
    mc: { longitude: mcLongitude, ...zodiacCoordinates(mcLongitude)! },
  }) as BirthChartData;
}

describe('chart evidence extraction', () => {
  let norfolkChart: BirthChartData;
  let sameSkyChart: BirthChartData;
  let contrastingChart: BirthChartData;
  let fallbackChart: BirthChartData;
  let chartWithoutLocation: BirthChartData;
  let chartWithoutTime: BirthChartData;

  beforeAll(() => {
    const log = jest.spyOn(console, 'log').mockImplementation(() => undefined);
    norfolkChart = calculateSwissFixture(SWISS_FIXTURES.norfolk);
    sameSkyChart = calculateSwissFixture(SWISS_FIXTURES.sameSkyDifferentLocation);
    contrastingChart = calculateSwissFixture(SWISS_FIXTURES.contrasting);
    chartWithoutLocation = calculateSwissBirthChart('1983-08-14', '16:21', undefined, undefined, {
      includeProgressed: false,
      includeElectional: false,
      includeTransits: false,
    });
    chartWithoutTime = calculateSwissBirthChart(
      SWISS_FIXTURES.norfolk.birthDate,
      undefined,
      SWISS_FIXTURES.norfolk.latitude,
      SWISS_FIXTURES.norfolk.longitude,
      {
        includeProgressed: false,
        includeElectional: false,
        includeTransits: false,
      },
    );
    fallbackChart = calculateFallbackBirthChart(
      SWISS_FIXTURES.norfolk.birthDate,
      SWISS_FIXTURES.norfolk.birthTime,
      SWISS_FIXTURES.norfolk.latitude,
      SWISS_FIXTURES.norfolk.longitude,
    );
    log.mockRestore();
  });

  it('is deterministic for identical Swiss-engine chart input', () => {
    const first = extractChartEvidence(norfolkChart);
    const second = extractChartEvidence(norfolkChart);

    expect(first).toEqual(second);
    expect(first.versions).toEqual({
      schema: '1.2.0',
      engine: '1.1.0',
      rankingModel: 'v1-heuristic-salience',
    });
    expect(first.rankingSemantics).toBe('Heuristic chart salience; not psychological certainty.');
    expect(first.provenance.calculationSource).toBe('swiss-real');
    expect(first.coverage.find((item) => item.field === 'aspects')?.status).toBe('available');
  });

  it('keeps extraction and synthesis invariant under input ordering changes', () => {
    const reordered: BirthChartData = {
      ...norfolkChart,
      positions: [...norfolkChart.positions].reverse(),
      planets: [...norfolkChart.planets].reverse(),
      aspects: [...norfolkChart.aspects].reverse(),
      aspectPatterns: [...(norfolkChart.aspectPatterns ?? [])].reverse(),
      midpoints: [...(norfolkChart.midpoints ?? [])].reverse(),
      fixedStars: [...(norfolkChart.fixedStars ?? [])].reverse(),
      karmic: [...(norfolkChart.karmic ?? [])].reverse(),
    };

    const originalPacket = extractChartEvidence(norfolkChart);
    const reorderedPacket = extractChartEvidence(reordered);
    expect(reorderedPacket).toEqual(originalPacket);
    expect(synthesizeNatalChart(reorderedPacket)).toEqual(synthesizeNatalChart(originalPacket));
  });

  it('recognizes contrasting real charts as different evidence packets', () => {
    const norfolk = extractChartEvidence(norfolkChart);
    const contrast = extractChartEvidence(contrastingChart);

    expect(contrast.evidence).not.toEqual(norfolk.evidence);
    expect(recordById(norfolk, 'placement:Sun')).not.toEqual(recordById(contrast, 'placement:Sun'));
  });

  it('preserves shared planetary placements while recognizing location-specific differences', () => {
    const norfolk = extractChartEvidence(norfolkChart);
    const sameSky = extractChartEvidence(sameSkyChart);
    const sunOne = recordById(norfolk, 'placement:Sun');
    const sunTwo = recordById(sameSky, 'placement:Sun');

    expect(sunOne?.category).toBe('planetary-placement');
    expect(sunTwo?.category).toBe('planetary-placement');
    if (sunOne?.category !== 'planetary-placement' || sunTwo?.category !== 'planetary-placement') {
      throw new Error('Expected Sun placement evidence in both packets.');
    }
    expect(sunOne.facts).toMatchObject({
      longitude: sunTwo.facts.longitude,
      sign: sunTwo.facts.sign,
      degree: sunTwo.facts.degree,
      minute: sunTwo.facts.minute,
    });
    expect(norfolk.evidence.filter((record) => record.category === 'angle')).not.toEqual(
      sameSky.evidence.filter((record) => record.category === 'angle'),
    );
  });

  it('retains supportive and challenging aspects as separate chart facts', () => {
    const aspects = extractChartEvidence(norfolkChart).evidence
      .filter((record) => record.category === 'aspect')
      .map((record) => (record.category === 'aspect' ? record.facts.type : ''));

    expect(aspects).toContain('Trine');
    expect(aspects).toContain('Square');
  });

  it('represents missing location and house data without using placeholder angles', () => {
    const packet = extractChartEvidence(chartWithoutLocation);
    const houseCoverage = packet.coverage.find((item) => item.field === 'houses-and-angles');

    expect(packet.provenance.locationStatus).toBe('missing');
    expect(packet.evidence.some((record) => record.category === 'angle')).toBe(false);
    expect(houseCoverage?.status).toBe('not-provided');
    expect(
      packet.evidence
        .filter((record) => record.category === 'planetary-placement')
        .every((record) => record.category !== 'planetary-placement' || record.facts.house === undefined),
    ).toBe(true);
  });

  it('marks omitted house cusps and angles as not provided, not rejected', () => {
    const chartWithoutHouseData = Object.assign({}, norfolkChart, {
      houses: [],
      ascendant: undefined,
      mc: undefined,
    }) as BirthChartData;
    const coverage = extractChartEvidence(chartWithoutHouseData).coverage.find(
      (item) => item.field === 'houses-and-angles',
    );

    expect(coverage).toMatchObject({
      status: 'not-provided',
      recordCounts: { supplied: 0, accepted: 0, rejected: 0, validated: 0 },
    });
  });

  it('surfaces conflicting stored house labels and uses the existing cusp calculation', () => {
    const original = extractChartEvidence(norfolkChart);
    const expectedSun = recordById(original, 'placement:Sun');
    if (expectedSun?.category !== 'planetary-placement' || expectedSun.facts.house === undefined) {
      throw new Error('Expected cusp-derived Sun house in the Swiss fixture.');
    }
    const wrongHouse = expectedSun.facts.house === 1 ? 2 : 1;
    const inconsistentChart: BirthChartData = {
      ...norfolkChart,
      positions: norfolkChart.positions.map((position) =>
        position.name === 'Sun' ? { ...position, house: wrongHouse } : position,
      ),
      planets: norfolkChart.planets.map((position) =>
        position.name === 'Sun' ? { ...position, house: wrongHouse } : position,
      ),
    };
    const packet = extractChartEvidence(inconsistentChart);
    const correctedSun = recordById(packet, 'placement:Sun');

    expect(correctedSun?.category).toBe('planetary-placement');
    if (correctedSun?.category !== 'planetary-placement') {
      throw new Error('Expected Sun placement evidence.');
    }
    expect(correctedSun.facts.house).toBe(expectedSun.facts.house);
    expect(packet.integrityIssues.some((issue) => issue.code === 'house-assignment-mismatch')).toBe(true);
  });

  it('lowers reliability and withholds time-sensitive houses when birth time is absent', () => {
    const packet = extractChartEvidence(chartWithoutTime);

    expect(packet.provenance.hasBirthTime).toBe(false);
    expect(packet.provenance.reliability).toBe('medium');
    expect(packet.evidence.some((record) => record.category === 'angle')).toBe(false);
    expect(packet.evidence.some((record) => record.category === 'angular-emphasis')).toBe(false);
    expect(
      packet.evidence
        .filter((record) => record.category === 'planetary-placement')
        .every(
          (record) =>
            record.category !== 'planetary-placement' ||
            !record.ranking.reasons.some((reason) => ['chart-ruler', 'angular-house'].includes(reason.rule)),
        ),
    ).toBe(true);
    expect(packet.coverage.find((item) => item.field === 'houses-and-angles')?.status).toBe('partial');
  });

  it('marks fallback evidence low reliability and ignores randomized retrograde and physical fields', () => {
    const packet = extractChartEvidence(fallbackChart);
    const changedRandomFields: BirthChartData = {
      ...fallbackChart,
      positions: fallbackChart.positions.map((position) => ({
        ...position,
        latitude: position.latitude + 100,
        distance: position.distance + 100,
        speed: -100,
        retrograde: !position.retrograde,
      })),
      planets: fallbackChart.planets.map((position) => ({
        ...position,
        latitude: position.latitude + 100,
        distance: position.distance + 100,
        speed: -100,
        retrograde: !position.retrograde,
      })),
    };

    expect(packet.provenance.calculationSource).toBe('mock-fallback');
    expect(packet.provenance.reliability).toBe('low');
    expect(packet.evidence.every((record) => record.reliability === 'low')).toBe(true);
    expect(recordById(packet, 'point:Chiron')).toBeUndefined();
    expect(recordById(packet, 'point:South Node')).toBeUndefined();
    expect(packet.coverage.find((item) => item.field === 'points.chiron')?.status).toBe('not-provided');
    expect(packet.coverage.find((item) => item.field === 'points.south-node')?.status).toBe('not-provided');
    expect(packet.evidence.some((record) => record.category === 'retrograde')).toBe(false);
    expect(extractChartEvidence(changedRandomFields).evidence).toEqual(packet.evidence);
    expect(
      extractChartEvidence(
        calculateFallbackBirthChart(
          SWISS_FIXTURES.norfolk.birthDate,
          SWISS_FIXTURES.norfolk.birthTime,
          SWISS_FIXTURES.norfolk.latitude,
          SWISS_FIXTURES.norfolk.longitude,
        ),
      ),
    ).toEqual(packet);
    expect(packet.coverage.find((item) => item.field === 'retrograde')?.status).toBe('unreliable');
    expect(packet.coverage.find((item) => item.field === 'aspect-patterns')?.status).toBe(
      'unreliable',
    );
  });

  it('does not invent unsupported points and explicitly identifies approximated progressions', () => {
    const packet = extractChartEvidence(norfolkChart);

    expect(recordById(packet, 'point:North Node')?.category).toBe('calculated-point');
    expect(recordById(packet, 'point:South Node')?.category).toBe('calculated-point');
    expect(recordById(packet, 'point:South Node')?.sourceRefs[0]).toEqual(expect.objectContaining({
      kind: 'derived-point',
      derivedFrom: 'North Node',
      method: 'mean-node-antipode',
    }));
    expect(recordById(packet, 'point:Chiron')?.category).toBe('calculated-point');
    const northNode = norfolkChart.positions.find((position) => position.name === 'North Node');
    const southNode = norfolkChart.positions.find((position) => position.name === 'South Node');
    const chiron = norfolkChart.positions.find((position) => position.name === 'Chiron');
    expect(northNode).toBeDefined();
    expect(southNode).toBeDefined();
    expect(chiron).toBeDefined();
    expect(Math.abs((((southNode!.longitude - northNode!.longitude + 540) % 360) - 180))).toBeCloseTo(180, 6);
    expect(recordById(packet, 'point:Chiron')?.sourceRefs[0]).toEqual(expect.objectContaining({
      kind: 'planet-position',
      planet: 'Chiron',
    }));
    expect(packet.coverage.find((item) => item.field === 'points.south-node')?.status).toBe('available');
    expect(packet.coverage.find((item) => item.field === 'points.chiron')?.status).toBe('available');
    expect(packet.coverage.find((item) => item.field === 'progressions')?.status).toBe('excluded');
    expect(packet.coverage.find((item) => item.field === 'aspect-applying-separating')?.status).toBe(
      'not-provided',
    );
  });

  it('ranks evidence consistently and explains placement scores with source-grounded factors', () => {
    const packet = extractChartEvidence(norfolkChart);
    const sun = recordById(packet, 'placement:Sun');

    expect(packet.evidence.map((record) => record.ranking.score)).toEqual(
      [...packet.evidence.map((record) => record.ranking.score)].sort((a, b) => b - a),
    );
    expect(sun?.category).toBe('planetary-placement');
    if (sun?.category !== 'planetary-placement') {
      throw new Error('Expected Sun placement evidence.');
    }
    expect(sun.ranking.reasons.map((reason) => reason.rule)).toContain('luminary');
    expect(sun.sourceRefs.some((source) => source.kind === 'planet-position' && source.path === 'positions')).toBe(true);
    expect(sun.ranking.score).toBeGreaterThan(0);
  });

  it('rejects natal aspects whose type or orb disagrees with engine geometry', () => {
    const positions = [
      positionAt('Sun', 350),
      positionAt('Moon', 110),
      positionAt('Mars', 230),
    ];
    const actualAspects = aspectsFor(positions);
    const pattern: AspectPattern = {
      type: 'Grand Trine',
      planets: ['Sun', 'Moon', 'Mars'],
      description: 'fixture',
      strength: 0.9,
      quality: 'harmonious',
    };
    const invalidAspects = actualAspects.map((aspect, index) =>
      index === 0
        ? { ...aspect, type: 'Square' }
        : index === 1
          ? { ...aspect, orb: -1 }
          : aspect,
    );
    const packet = extractChartEvidence(
      chartWithFacts(norfolkChart, positions, {
        aspects: invalidAspects,
        aspectPatterns: [pattern],
      }),
    );
    const coverage = packet.coverage.find((item) => item.field === 'aspects');

    expect(coverage?.status).toBe('partial');
    expect(coverage?.recordCounts).toEqual({ supplied: 3, accepted: 1, rejected: 2, validated: 1 });
    expect(packet.integrityIssues.filter((issue) => issue.code === 'aspect-invalid')).toHaveLength(2);
    expect(packet.coverage.find((item) => item.field === 'aspect-patterns')).toMatchObject({
      status: 'rejected',
      recordCounts: { supplied: 1, accepted: 0, rejected: 1, validated: 0 },
    });
  });

  it('verifies configurations from the aspect graph, including trines across 0°', () => {
    const positions = [
      positionAt('Sun', 350),
      positionAt('Moon', 110),
      positionAt('Mars', 230),
    ];
    const pattern: AspectPattern = {
      type: 'Grand Trine',
      planets: ['Sun', 'Moon', 'Mars'],
      description: 'fixture',
      strength: 0.9,
      quality: 'harmonious',
    };
    const packet = extractChartEvidence(
      chartWithFacts(norfolkChart, positions, {
        aspects: aspectsFor(positions),
        aspectPatterns: [pattern],
      }),
    );
    const configuration = recordById(packet, 'configuration:Grand Trine:Mars|Moon|Sun');

    expect(configuration?.category).toBe('configuration');
    if (configuration?.category !== 'configuration') {
      throw new Error('Expected verified Grand Trine evidence.');
    }
    expect(configuration.facts.verification).toBe('verified');
    expect(configuration.sourceRefs.filter((source) => source.kind === 'aspect')).toHaveLength(3);
    expect(packet.coverage.find((item) => item.field === 'aspect-patterns')?.recordCounts).toEqual({
      supplied: 1,
      accepted: 1,
      rejected: 0,
      validated: 1,
    });
  });

  it('rejects configurations without the required aspect relationships and reports total rejection', () => {
    const positions = [
      positionAt('Sun', 350),
      positionAt('Moon', 110),
      positionAt('Mars', 230),
    ];
    const pattern: AspectPattern = {
      type: 'Grand Trine',
      planets: ['Sun', 'Moon', 'Mars'],
      description: 'fixture',
      strength: 0.9,
      quality: 'harmonious',
    };
    const packet = extractChartEvidence(
      chartWithFacts(norfolkChart, positions, {
        aspects: aspectsFor(positions).slice(0, 1),
        aspectPatterns: [pattern],
      }),
    );
    const coverage = packet.coverage.find((item) => item.field === 'aspect-patterns');

    expect(recordById(packet, 'configuration:Grand Trine:Mars|Moon|Sun')).toBeUndefined();
    expect(coverage?.status).toBe('rejected');
    expect(coverage?.recordCounts).toEqual({ supplied: 1, accepted: 0, rejected: 1, validated: 0 });
    expect(packet.integrityIssues.some((issue) => issue.code === 'configuration-invalid')).toBe(true);
  });

  it('reports partially accepted configuration coverage', () => {
    const positions = [
      positionAt('Sun', 350),
      positionAt('Moon', 110),
      positionAt('Mars', 230),
    ];
    const valid: AspectPattern = {
      type: 'Grand Trine',
      planets: ['Sun', 'Moon', 'Mars'],
      description: 'fixture',
      strength: 0.9,
      quality: 'harmonious',
    };
    const unsupported: AspectPattern = {
      ...valid,
      type: 'Yod',
      focalPlanet: 'Sun',
    };
    const packet = extractChartEvidence(
      chartWithFacts(norfolkChart, positions, {
        aspects: aspectsFor(positions),
        aspectPatterns: [valid, unsupported],
      }),
    );

    expect(packet.coverage.find((item) => item.field === 'aspect-patterns')).toMatchObject({
      status: 'partial',
      recordCounts: { supplied: 2, accepted: 1, rejected: 1, validated: 1 },
    });
  });

  it('validates Kite topology independently of planet ordering and focal vertex', () => {
    const trineVertices = ['Sun', 'Moon', 'Mars'];
    const fourthPlanet = 'Jupiter';

    for (const focalPlanet of trineVertices) {
      const [firstPartner, secondPartner] = trineVertices.filter(
        (planet) => planet !== focalPlanet,
      );
      const positions = [
        positionAt(focalPlanet, 0),
        positionAt(firstPartner, 120),
        positionAt(secondPartner, 240),
        positionAt(fourthPlanet, 180),
      ];
      const aspects = aspectsFor(positions);

      for (const order of permutations(positions.map((position) => position.name))) {
        const packet = extractChartEvidence(
          chartWithFacts(norfolkChart, positions, {
            aspects,
            aspectPatterns: [patternFor('Kite', order, focalPlanet)],
          }),
        );

        expect(
          recordById(packet, 'configuration:Kite:Jupiter|Mars|Moon|Sun'),
        ).toBeDefined();
        expect(
          packet.coverage.find((item) => item.field === 'aspect-patterns')?.recordCounts,
        ).toEqual({ supplied: 1, accepted: 1, rejected: 0, validated: 1 });
      }
    }
  });

  it('rejects Kite topology with a missing trine, missing sextile, or incorrect opposition', () => {
    const positions = [
      positionAt('Sun', 0),
      positionAt('Moon', 120),
      positionAt('Mars', 240),
      positionAt('Jupiter', 180),
    ];
    const aspects = aspectsFor(positions);
    const noSunMoonTrine = aspects.filter(
      (aspect) => !(aspectConnects(aspect, 'Sun', 'Moon') && aspect.type === 'Trine'),
    );
    const noMoonJupiterSextile = aspects.filter(
      (aspect) => !(aspectConnects(aspect, 'Moon', 'Jupiter') && aspect.type === 'Sextile'),
    );
    const incorrectOppositionPositions = [
      positionAt('Sun', 0),
      positionAt('Moon', 120),
      positionAt('Mars', 240),
      positionAt('Jupiter', 150),
    ];
    const cases = [
      { label: 'missing trine', positions, aspects: noSunMoonTrine },
      { label: 'missing sextile', positions, aspects: noMoonJupiterSextile },
      {
        label: 'incorrect opposition',
        positions: incorrectOppositionPositions,
        aspects: aspectsFor(incorrectOppositionPositions),
      },
    ];

    for (const testCase of cases) {
      const packet = extractChartEvidence(
        chartWithFacts(norfolkChart, testCase.positions, {
          aspects: testCase.aspects,
          aspectPatterns: [patternFor('Kite', testCase.positions.map((position) => position.name), 'Sun')],
        }),
      );

      expect(recordById(packet, 'configuration:Kite:Jupiter|Mars|Moon|Sun')).toBeUndefined();
      expect(
        packet.coverage.find((item) => item.field === 'aspect-patterns')?.recordCounts,
      ).toEqual({ supplied: 1, accepted: 0, rejected: 1, validated: 0 });
      expect(
        packet.integrityIssues.some(
          (issue) =>
            issue.code === 'configuration-invalid' && issue.detail.startsWith('Kite:'),
        ),
      ).toBe(true);
    }
  });

  it('rejects malformed Kite topology and ambiguous fourth-planet candidates', () => {
    const positions = [
      positionAt('Sun', 0),
      positionAt('Moon', 120),
      positionAt('Mars', 240),
      positionAt('Jupiter', 180),
      positionAt('Venus', 90),
    ];
    const aspects = aspectsFor(positions);
    const malformedPlanets = [
      ['Sun', 'Sun', 'Moon', 'Mars'],
      ['Sun', 'Moon', 'Mars'],
      ['Sun', 'Moon', 'Mars', 'Jupiter', 'Venus'],
    ];

    for (const planets of malformedPlanets) {
      const packet = extractChartEvidence(
        chartWithFacts(norfolkChart, positions, {
          aspects,
          aspectPatterns: [patternFor('Kite', planets, 'Sun')],
        }),
      );
      expect(
        packet.integrityIssues.some(
          (issue) =>
            issue.code === 'configuration-invalid' && issue.detail.startsWith('Kite:'),
        ),
      ).toBe(true);
    }

    const missingFocal = extractChartEvidence(
      chartWithFacts(norfolkChart, positions, {
        aspects,
        aspectPatterns: [patternFor('Kite', ['Sun', 'Moon', 'Mars', 'Jupiter'], 'Venus')],
      }),
    );
    expect(
      missingFocal.integrityIssues.some(
        (issue) => issue.code === 'configuration-invalid' && issue.detail.startsWith('Kite:'),
      ),
    ).toBe(true);

    const twoCandidateGraph = aspectPresence([
      ['Focal', 'A', 'Trine'],
      ['Focal', 'B', 'Trine'],
      ['Focal', 'C', 'Trine'],
      ['A', 'B', 'Trine'],
      ['A', 'C', 'Trine'],
      ['Focal', 'B', 'Opposition'],
      ['Focal', 'C', 'Opposition'],
      ['B', 'A', 'Sextile'],
      ['B', 'C', 'Sextile'],
      ['C', 'A', 'Sextile'],
      ['C', 'B', 'Sextile'],
    ]);
    expect(
      kiteTopologyProblem(['Focal', 'A', 'B', 'C'], 'Focal', twoCandidateGraph),
    ).toMatch(/three-planet Grand Trine/);
  });

  it('validates Mystic Rectangle topology independently of planet ordering', () => {
    const positions = [
      positionAt('Sun', 0),
      positionAt('Moon', 60),
      positionAt('Mars', 180),
      positionAt('Jupiter', 240),
    ];
    const aspects = aspectsFor(positions);

    for (const order of permutations(positions.map((position) => position.name))) {
      const packet = extractChartEvidence(
        chartWithFacts(norfolkChart, positions, {
          aspects,
          aspectPatterns: [patternFor('Mystic Rectangle', order)],
        }),
      );

      expect(
        recordById(packet, 'configuration:Mystic Rectangle:Jupiter|Mars|Moon|Sun'),
      ).toBeDefined();
      expect(
        packet.coverage.find((item) => item.field === 'aspect-patterns')?.recordCounts,
      ).toEqual({ supplied: 1, accepted: 1, rejected: 0, validated: 1 });
    }
  });

  it('rejects Mystic Rectangles with missing cross-edges, incorrect cross-aspects, or overlapping oppositions', () => {
    const missingCrossEdgePositions = [
      positionAt('Sun', 0),
      positionAt('Moon', 60),
      positionAt('Mars', 180),
      positionAt('Jupiter', 250),
    ];
    const incorrectCrossEdgePositions = [
      positionAt('Sun', 0),
      positionAt('Moon', 90),
      positionAt('Mars', 180),
      positionAt('Jupiter', 270),
    ];
    const overlappingOppositionPositions = [
      positionAt('Sun', 0),
      positionAt('Moon', 174),
      positionAt('Mars', 186),
      positionAt('Jupiter', 90),
    ];
    const cases = [
      missingCrossEdgePositions,
      incorrectCrossEdgePositions,
      overlappingOppositionPositions,
    ];

    for (const positions of cases) {
      const packet = extractChartEvidence(
        chartWithFacts(norfolkChart, positions, {
          aspects: aspectsFor(positions),
          aspectPatterns: [
            patternFor(
              'Mystic Rectangle',
              positions.map((position) => position.name),
            ),
          ],
        }),
      );

      expect(
        recordById(packet, 'configuration:Mystic Rectangle:Jupiter|Mars|Moon|Sun'),
      ).toBeUndefined();
      expect(
        packet.coverage.find((item) => item.field === 'aspect-patterns')?.recordCounts,
      ).toEqual({ supplied: 1, accepted: 0, rejected: 1, validated: 0 });
      expect(
        packet.integrityIssues.some(
          (issue) =>
            issue.code === 'configuration-invalid' &&
            issue.detail.startsWith('Mystic Rectangle:'),
        ),
      ).toBe(true);
    }
  });

  it('rejects Mystic Rectangle aspect counts that do not form an alternating cycle', () => {
    const planets = ['A', 'B', 'C', 'D'];
    const validCycle = aspectPresence([
      ['A', 'C', 'Opposition'],
      ['B', 'D', 'Opposition'],
      ['A', 'D', 'Trine'],
      ['B', 'C', 'Trine'],
      ['A', 'B', 'Sextile'],
      ['C', 'D', 'Sextile'],
    ]);
    const aggregateCountsWithoutCycle = aspectPresence([
      ['A', 'C', 'Opposition'],
      ['B', 'D', 'Opposition'],
      ['A', 'B', 'Trine'],
      ['A', 'D', 'Trine'],
      ['B', 'C', 'Sextile'],
      ['C', 'D', 'Sextile'],
    ]);
    const incorrectCrossCounts = aspectPresence([
      ['A', 'C', 'Opposition'],
      ['B', 'D', 'Opposition'],
      ['A', 'D', 'Trine'],
      ['B', 'C', 'Trine'],
      ['A', 'B', 'Sextile'],
      ['C', 'D', 'Square'],
    ]);
    const overlappingOppositions = aspectPresence([
      ['A', 'B', 'Opposition'],
      ['A', 'C', 'Opposition'],
      ['B', 'D', 'Trine'],
      ['C', 'D', 'Trine'],
      ['A', 'D', 'Sextile'],
      ['B', 'C', 'Sextile'],
    ]);

    expect(mysticRectangleTopologyProblem(planets, validCycle)).toBeNull();
    expect(
      mysticRectangleTopologyProblem(planets, aggregateCountsWithoutCycle),
    ).not.toBeNull();
    expect(mysticRectangleTopologyProblem(planets, incorrectCrossCounts)).not.toBeNull();
    expect(mysticRectangleTopologyProblem(planets, overlappingOppositions)).not.toBeNull();
  });

  it('validates midpoint wraparound, coordinates, constituents, and associated aspects', () => {
    const positions = [
      positionAt('Sun', 359),
      positionAt('Moon', 1),
      positionAt('Mercury', 180),
    ];
    const midpointPosition = circularMidpoint(359, 1);
    expect(midpointPosition).toBe(0);
    const validMidpoint: Midpoint = {
      point1: 'Sun',
      point2: 'Moon',
      position: midpointPosition,
      sign: 'Aries',
      degree: 0,
      minute: 0,
      planetAspects: [{ planet: 'Mercury', aspect: 'Opposition', orb: 0, influence: 'negative' }],
    };
    const invalidMidpoint: Midpoint = {
      ...validMidpoint,
      point1: 'Sun',
      point2: 'Mercury',
      position: 180,
      sign: 'Libra',
      degree: 0,
      minute: 0,
      planetAspects: [{ planet: 'Missing', aspect: 'Trine', orb: 0, influence: 'positive' }],
    };
    const invalidCoordinates: Midpoint = {
      ...validMidpoint,
      sign: 'Taurus',
    };
    const packet = extractChartEvidence(
      chartWithFacts(norfolkChart, positions, {
        aspects: [],
        midpoints: [invalidMidpoint, invalidCoordinates, validMidpoint],
      }),
    );
    const midpoint = recordById(packet, 'midpoint:Sun:Moon');

    expect(midpoint?.category).toBe('midpoint');
    if (midpoint?.category !== 'midpoint') throw new Error('Expected midpoint evidence.');
    expect(midpoint.facts.position).toBe(0);
    expect(midpoint.sourceRefs.some((source) => source.kind === 'midpoint-aspect')).toBe(true);
    expect(packet.coverage.find((item) => item.field === 'midpoints')).toMatchObject({
      status: 'partial',
      recordCounts: { supplied: 3, accepted: 1, rejected: 2, validated: 1 },
    });
    expect(packet.integrityIssues.some((issue) => issue.code === 'midpoint-invalid')).toBe(true);
  });

  it('rejects midpoint aspect claims that do not match calculated separation', () => {
    const positions = [
      positionAt('Sun', 359),
      positionAt('Moon', 1),
      positionAt('Mercury', 180),
    ];
    const midpoint: Midpoint = {
      point1: 'Sun',
      point2: 'Moon',
      position: 0,
      sign: 'Aries',
      degree: 0,
      minute: 0,
      planetAspects: [{ planet: 'Mercury', aspect: 'Trine', orb: 0, influence: 'positive' }],
    };
    const packet = extractChartEvidence(
      chartWithFacts(norfolkChart, positions, { aspects: [], midpoints: [midpoint] }),
    );

    expect(recordById(packet, 'midpoint:Sun:Moon')).toBeUndefined();
    expect(packet.integrityIssues.some((issue) => issue.code === 'midpoint-aspect-invalid')).toBe(true);
    expect(packet.coverage.find((item) => item.field === 'midpoints')?.status).toBe('rejected');
  });

  it('validates fixed-star catalogue fields and actual planetary angular separation', () => {
    const definition = getFixedStarDefinition('Regulus');
    if (!definition) throw new Error('Expected Regulus fixture definition.');
    const positions = [positionAt('Sun', definition.longitude), positionAt('Moon', 10)];
    const validStar: FixedStar = {
      ...definition,
      position: definition.longitude,
      aspect: {
        type: getFixedStarAspectType(0),
        planet: 'Sun',
        planetPosition: definition.longitude,
        difference: 0,
        influence: 'catalogue association',
      },
    };
    const invalidStar: FixedStar = {
      ...validStar,
      position: 361,
      aspect: {
        ...validStar.aspect!,
        planet: 'Moon',
        planetPosition: 10,
        difference: 0,
      },
    };
    const packet = extractChartEvidence(
      chartWithFacts(norfolkChart, positions, { fixedStars: [invalidStar, validStar] }),
    );

    expect(recordById(packet, 'fixed-star:Regulus:Sun')?.category).toBe('fixed-star');
    expect(packet.coverage.find((item) => item.field === 'fixed-stars')).toMatchObject({
      status: 'partial',
      recordCounts: { supplied: 2, accepted: 1, rejected: 1, validated: 1 },
    });
    expect(packet.integrityIssues.some((issue) => issue.code === 'fixed-star-association-invalid')).toBe(true);
  });

  it('validates Placidus, Equal, and Whole Sign cusp geometry across zodiac wraparound', () => {
    const ascendant = 350;
    const mc = 260;
    const validPlacidus = chartWithHouseSystem(
      chartWithFacts(norfolkChart, [positionAt('Sun', 5)]),
      'Placidus',
      houseCusps(ascendant),
      ascendant,
      mc,
    );
    const placidusPacket = extractChartEvidence(validPlacidus);
    expect(placidusPacket.coverage.find((item) => item.field === 'houses-and-angles')?.status).toBe(
      'available',
    );
    expect(placidusPacket.provenance).toMatchObject({ houseSystem: 'Placidus', houseSystemSource: 'declared' });
    expect(placidusPacket.evidence.some((record) => record.category === 'planetary-placement' && record.facts.house === 1)).toBe(true);

    const equalAscendant = 45;
    const equalPacket = extractChartEvidence(
      chartWithHouseSystem(
        norfolkChart,
        'Equal',
        houseCusps(equalAscendant),
        equalAscendant,
        315,
      ),
    );
    expect(equalPacket.provenance).toMatchObject({ houseSystem: 'Equal', houseSystemSource: 'declared' });
    expect(equalPacket.coverage.find((item) => item.field === 'houses-and-angles')?.status).toBe(
      'available',
    );

    const wholeSignPacket = extractChartEvidence(
      chartWithHouseSystem(norfolkChart, 'Whole Sign', houseCusps(30), 45, 315),
    );
    expect(wholeSignPacket.provenance).toMatchObject({ houseSystem: 'Whole Sign', houseSystemSource: 'declared' });
    expect(wholeSignPacket.coverage.find((item) => item.field === 'houses-and-angles')?.status).toBe(
      'available',
    );
    const inferredWholeSign = Object.assign({}, norfolkChart, {
      houses: houseCusps(30),
      ascendant: { longitude: 45, ...zodiacCoordinates(45)! },
      mc: { longitude: 315, ...zodiacCoordinates(315)! },
    }) as BirthChartData;
    expect(
      extractChartEvidence(inferredWholeSign).coverage.find(
        (item) => item.field === 'houses-and-angles',
      )?.status,
    ).toBe('available');

    const invalidEqualPacket = extractChartEvidence(
      chartWithHouseSystem(norfolkChart, 'Equal', houseCusps(30), 45, 315),
    );
    expect(invalidEqualPacket.coverage.find((item) => item.field === 'houses-and-angles')?.status).toBe(
      'rejected',
    );
    expect(invalidEqualPacket.evidence.some((record) => record.category === 'angular-emphasis')).toBe(
      false,
    );
  });

  it('infers Whole Sign at a sign-boundary Ascendant and rejects unsupported declarations', () => {
    const inferredWholeSignAtBoundary = Object.assign({}, norfolkChart, {
      houses: houseCusps(30),
      ascendant: { longitude: 30, ...zodiacCoordinates(30)! },
      mc: { longitude: 300, ...zodiacCoordinates(300)! },
    }) as BirthChartData;
    const wholeSignPacket = extractChartEvidence(inferredWholeSignAtBoundary);
    const wholeSignCoverage = wholeSignPacket.coverage.find(
      (item) => item.field === 'houses-and-angles',
    );
    expect(wholeSignCoverage?.status).toBe('available');
    expect(wholeSignCoverage?.reason).toContain('Whole Sign');
    expect(wholeSignPacket.provenance).toMatchObject({ houseSystem: 'Whole Sign', houseSystemSource: 'inferred' });

    const inferredEqual = Object.assign({}, norfolkChart, {
      houses: houseCusps(45),
      ascendant: { longitude: 45, ...zodiacCoordinates(45)! },
      mc: { longitude: 315, ...zodiacCoordinates(315)! },
    }) as BirthChartData;
    const equalCoverage = extractChartEvidence(inferredEqual).coverage.find(
      (item) => item.field === 'houses-and-angles',
    );
    expect(equalCoverage?.status).toBe('available');
    expect(equalCoverage?.reason).toContain('Equal');
    expect(extractChartEvidence(inferredEqual).provenance).toMatchObject({ houseSystem: 'Equal', houseSystemSource: 'inferred' });

    const unsupported = Object.assign({}, norfolkChart, {
      metadata: { ...norfolkChart.metadata, houseSystem: 'Koch' },
    }) as BirthChartData;
    const unsupportedPacket = extractChartEvidence(unsupported);
    const unsupportedCoverage = unsupportedPacket.coverage.find(
      (item) => item.field === 'houses-and-angles',
    );
    expect(unsupportedCoverage?.status).toBe('rejected');
    expect(
      unsupportedPacket.integrityIssues.some(
        (issue) =>
          issue.code === 'house-geometry-invalid' &&
          issue.detail.includes('Unsupported declared house system Koch'),
      ),
    ).toBe(true);
    expect(
      unsupportedPacket.evidence
        .filter((record) => record.category === 'planetary-placement')
        .every(
          (record) =>
            record.category !== 'planetary-placement' || record.facts.house === undefined,
        ),
    ).toBe(true);
    expect(
      unsupportedPacket.evidence.some((record) => record.category === 'angular-emphasis'),
    ).toBe(false);
  });

  it('rejects invalid cusp geometry instead of deriving house placements from it', () => {
    const cusps = houseCusps(350);
    cusps[5] = { ...cusps[5], longitude: cusps[4].longitude, position: cusps[4].position };
    const packet = extractChartEvidence(
      chartWithHouseSystem(norfolkChart, 'Equal', cusps, 350, 260),
    );

    expect(packet.coverage.find((item) => item.field === 'houses-and-angles')?.status).toBe(
      'rejected',
    );
    expect(packet.evidence.some((record) => record.category === 'angular-emphasis')).toBe(false);
    expect(
      packet.evidence
        .filter((record) => record.category === 'planetary-placement')
        .every((record) => record.category !== 'planetary-placement' || record.facts.house === undefined),
    ).toBe(true);
    expect(packet.integrityIssues.some((issue) => issue.code === 'house-geometry-invalid')).toBe(true);
  });

  it('preserves identical planetary longitudes while differing on valid houses and angles', () => {
    const firstChart = chartWithHouseSystem(
      norfolkChart,
      'Equal',
      houseCusps(10),
      10,
      280,
    );
    const secondChart = chartWithHouseSystem(
      norfolkChart,
      'Equal',
      houseCusps(40),
      40,
      310,
    );
    const firstPacket = extractChartEvidence(firstChart);
    const secondPacket = extractChartEvidence(secondChart);
    const firstSun = recordById(firstPacket, 'placement:Sun');
    const secondSun = recordById(secondPacket, 'placement:Sun');

    expect(firstChart.positions.map((position) => position.longitude)).toEqual(
      secondChart.positions.map((position) => position.longitude),
    );
    expect(firstSun?.category).toBe('planetary-placement');
    expect(secondSun?.category).toBe('planetary-placement');
    if (firstSun?.category !== 'planetary-placement' || secondSun?.category !== 'planetary-placement') {
      throw new Error('Expected placement records in both packets.');
    }
    expect(firstSun.facts.house).not.toBe(secondSun.facts.house);
    expect(firstPacket.evidence.filter((record) => record.category === 'angle')).not.toEqual(
      secondPacket.evidence.filter((record) => record.category === 'angle'),
    );
  });

  it('rejects karmic indicators with invalid houses or unsupported associated aspects', () => {
    const node = norfolkChart.positions.find((position) => position.name === 'North Node');
    if (!node) throw new Error('Expected North Node in Swiss fixture.');
    const house = norfolkChart.positions.find((position) => position.name === 'North Node')?.house ?? 1;
    const invalidHouse: KarmicIndicator = {
      type: 'North Node',
      position: node.longitude,
      sign: node.sign,
      house: 13,
      aspects: [],
      interpretation: 'ignored',
      lessons: [],
    };
    const invalidAspect: KarmicIndicator = {
      ...invalidHouse,
      house,
      aspects: [{ planet: 'Moon', aspect: 'Square', orb: 99, karmicMeaning: 'ignored' }],
    };
    const packet = extractChartEvidence(
      chartWithFacts(norfolkChart, norfolkChart.positions, {
        aspects: norfolkChart.aspects,
        karmic: [invalidHouse, invalidAspect],
      }),
    );

    expect(recordById(packet, 'karmic:North Node')).toBeUndefined();
    expect(packet.coverage.find((item) => item.field === 'karmic-indicators')).toMatchObject({
      status: 'rejected',
      recordCounts: { supplied: 2, accepted: 0, rejected: 2, validated: 0 },
    });
    expect(packet.integrityIssues.some((issue) => issue.code === 'karmic-invalid')).toBe(true);
    expect(packet.integrityIssues.some((issue) => issue.code === 'karmic-aspect-invalid')).toBe(true);
  });

  it('orders integrity issues deterministically', () => {
    const positions = [positionAt('Sun', 359), positionAt('Moon', 1)];
    const invalidMidpoint: Midpoint = {
      point1: 'Sun',
      point2: 'Moon',
      position: 180,
      sign: 'Libra',
      degree: 0,
      minute: 0,
      planetAspects: [],
    };
    const chart = chartWithFacts(norfolkChart, positions, {
      aspects: [
        {
          planet1: { name: 'Sun', longitude: 359 },
          planet2: { name: 'Moon', longitude: 1 },
          type: 'Square',
          orb: -2,
        },
      ],
      midpoints: [invalidMidpoint],
    });

    const firstIssues = extractChartEvidence(chart).integrityIssues;
    expect(firstIssues).toEqual(extractChartEvidence(chart).integrityIssues);
    expect(firstIssues).toEqual(
      [...firstIssues].sort(
        (left, right) =>
          left.code.localeCompare(right.code) ||
          (left.source ?? '').localeCompare(right.source ?? '') ||
          left.detail.localeCompare(right.detail),
      ),
    );
  });
});
