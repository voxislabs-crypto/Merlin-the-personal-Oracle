import {
  adaptAtmosphereSources,
  type AtmosphereStormSource,
} from '@/lib/atmosphere/adapters';
import { composeTodayOracle } from '@/lib/atmosphere/today-oracle/compose';
import type { TodayMoveMemory } from '@/lib/atmosphere/today-oracle/types';
import { computeAtmosphere } from '@/lib/atmosphere/compute';
import type {
  AtmospherePredictiveEventInput,
  AtmospherePressureWindowSource,
} from '@/lib/atmosphere/types';

const TODAY = '2026-08-22';

function event(
  transitingPlanet: string,
  aspect: string,
  natalPlanet: string,
  intensity: number,
  domains: NonNullable<AtmospherePredictiveEventInput['domains']>,
): AtmospherePredictiveEventInput {
  return {
    eventId: `${transitingPlanet}-${aspect}-${natalPlanet}`,
    scores: { intensity, confidence: 0.8, volatility: 0.3 },
    transit: { transitingPlanet, aspect, natalPlanet },
    timing: {
      phase: 'peaking',
      startsAt: `${TODAY}T00:00:00.000Z`,
      peakAt: `${TODAY}T12:00:00.000Z`,
      endsAt: `${TODAY}T23:59:00.000Z`,
      daysToPeak: 0,
    },
    domains,
  };
}

function pressureWindow(events: AtmospherePredictiveEventInput[]): AtmospherePressureWindowSource {
  return {
    timezoneOffsetHours: 0,
    personaNeutral: true,
    explainability: {
      globalPressure: 70,
      confidence: 80,
      topDrivers: [],
      windowStartIso: `${TODAY}T00:00:00.000Z`,
      windowEndIso: `${TODAY}T23:59:00.000Z`,
      weightingBreakdown: {},
      personalizationBreakdown: {},
      domainScores: [],
      archetypes: [],
      safety: { grounding: [], caution: [], agency: [] },
    },
    predictive: {
      generatedAt: `${TODAY}T00:00:00.000Z`,
      windowDays: 7,
      events,
      lunarTiming: {
        phase: 'First Quarter',
        illumination: 0.5,
        actionBias: 'build',
        isVoidOfCourse: false,
        guidance: 'Build steadily.',
      },
      progressedMoon: {
        sign: 'Leo',
        degree: 12,
        yearsProgressed: 40,
        emphasis: ['self'],
      },
    },
  };
}

function buildOracle(options: {
  events?: AtmospherePredictiveEventInput[];
  orb?: number;
  memory?: TodayMoveMemory | null;
  coreType?: string;
  maskType?: string;
  storms?: AtmosphereStormSource[];
}) {
  const events = options.events || [];
  const sources = adaptAtmosphereSources({
    date: TODAY,
    pressureWindow: pressureWindow(events),
    storms: options.storms,
    transits: events.flatMap((item) =>
      item.transit?.transitingPlanet && item.transit.aspect && item.transit.natalPlanet
        ? [{
            transitingPlanet: item.transit.transitingPlanet,
            transitingSign: 'Aries',
            natalPlanet: item.transit.natalPlanet,
            aspect: item.transit.aspect,
            orb: options.orb ?? 1.5,
            exact: (options.orb ?? 1.5) < 1,
          }]
        : [],
    ),
    personality: options.coreType && options.maskType
      ? {
          firmware: {
            label: 'Core',
            sublabel: 'Inner drive',
            mbtiType: options.coreType,
            confidence: 80,
            archetype: 'Strategist',
            description: 'Core profile.',
          },
          hardware: {
            label: 'Mask',
            sublabel: 'Outer style',
            mbtiType: options.maskType,
            confidence: 75,
            archetype: 'Catalyst',
            description: 'Mask profile.',
          },
        }
      : null,
  });
  const packet = computeAtmosphere(sources.input);

  return {
    packet,
    brief: composeTodayOracle({ packet, sources, memory: options.memory }),
  };
}

describe('composeTodayOracle', () => {
  it('creates a supportive opening tied to a current transit fact', () => {
    const result = buildOracle({
      events: [
        event('Venus', 'Sextile', 'Moon', 68, [
          { name: 'love', impact: 70, valence: 0.8 },
        ]),
      ],
    });

    expect(result.brief.polarity).toBe('supportive');
    expect(result.brief.whatHappening).toContain('Venus sextile Moon');
    expect(result.brief.whyItMatters).toContain('natal Moon');
    expect(result.brief.howToRide).toContain('opening');
    expect(result.brief.move).not.toContain('No intervention');
  });

  it('keeps challenging guidance proportionate and evidence-linked', () => {
    const result = buildOracle({
      events: [
        event('Mars', 'Square', 'Moon', 76, [
          { name: 'family', impact: 75, valence: -0.8 },
        ]),
      ],
    });

    expect(result.brief.polarity).toBe('challenging');
    expect(result.brief.evidence[0].display).toBe('Mars square Moon');
    expect(result.brief.whatHappening).toContain('pressure, not a prediction');
    expect(result.brief.howToRide).toContain('Slow the irreversible response');
    expect(result.brief.move).toContain('Wait before sending a heated reply');
  });

  it('keeps simultaneous supportive and challenging signals in one mixed chain', () => {
    const result = buildOracle({
      events: [
        event('Mars', 'Square', 'Moon', 74, [
          { name: 'family', impact: 75, valence: -0.7 },
        ]),
        event('Jupiter', 'Trine', 'Sun', 72, [
          { name: 'career', impact: 68, valence: 0.7 },
        ]),
      ],
    });

    expect(result.brief.polarity).toBe('mixed');
    expect(result.brief.whatHappening).toContain('mixed support and friction');
    expect(result.brief.howToRide).toContain('coexist');
    expect(result.brief.move).toContain('reversible part');
    const lead = result.brief.evidence.find((fact) => fact.key === result.brief.leadFactKey);
    if (!lead) throw new Error('Expected the composed lead fact to exist.');
    expect(result.brief.whatHappening).toContain(lead.display);
    expect(result.brief.whyItMatters).toContain(
      `natal ${lead.natal[0].toUpperCase()}${lead.natal.slice(1)}`,
    );
  });

  it('names multiple scored domains in the personal-relevance slot', () => {
    const result = buildOracle({
      events: [
        event('Mars', 'Square', 'Moon', 78, [
          { name: 'family', impact: 78, valence: -0.8 },
          { name: 'career', impact: 72, valence: -0.6 },
          { name: 'health', impact: 68, valence: -0.5 },
        ]),
      ],
    });

    expect(result.brief.domains).toHaveLength(3);
    expect(result.brief.whyItMatters).toContain('home');
    expect(result.brief.whyItMatters).toContain('work');
    expect(result.brief.whyItMatters).toContain('body and energy');
  });

  it('carries a move forward only while its same transit window remains active', () => {
    const eventToday = event('Saturn', 'Square', 'Sun', 78, [
      { name: 'career', impact: 78, valence: -0.8 },
    ]);
    const result = buildOracle({
      events: [eventToday],
      memory: {
        date: '2026-08-21',
        themeId: 'structure-duty',
        factKey: 'saturn square sun',
        move: 'Yesterday’s stored move.',
      },
    });

    expect(result.brief.carriedOver).toBe(true);
    expect(result.brief.whatHappening).toContain('remains active from yesterday');
    expect(result.brief.move).toContain('Continue the same step');
  });

  it('returns an explicit no-intervention result when no current fact exists', () => {
    const result = buildOracle({});

    expect(result.brief.polarity).toBe('neutral');
    expect(result.brief.intervention).toBe('none');
    expect(result.brief.whatHappening).toContain('unscored');
    expect(result.brief.move).toContain('No intervention is justified');
  });

  it('uses a dated storm fact when no predictive transit event is available', () => {
    const result = buildOracle({
      storms: [
        {
          date: TODAY,
          title: 'Saturn Square Moon',
          intensity: 'moderate',
          intensityScore: 7,
          transitingPlanet: 'Saturn',
          natalPlanet: 'Moon',
          aspect: 'Square',
          lifeArea: 'Family',
          phase: 'peak',
        },
      ],
    });

    expect(result.brief.polarity).toBe('challenging');
    expect(result.brief.evidence[0].display).toBe('Saturn square Moon');
  });

  it('does not turn a weak current signal into an intervention', () => {
    const result = buildOracle({
      events: [
        event('Mercury', 'Trine', 'Moon', 35, [
          { name: 'self', impact: 30, valence: 0.3 },
        ]),
      ],
      orb: 8,
    });

    expect(result.brief.intervention).toBe('none');
    expect(result.brief.move).toContain('No intervention is justified');
  });

  it('uses a general theme instead of inventing a domain for unmapped points', () => {
    const result = buildOracle({
      events: [
        event('Chiron', 'Square', 'Ascendant', 70, [
          { name: 'self', impact: 64, valence: -0.5 },
        ]),
      ],
    });

    expect(result.brief.themeId).toBe('general-signal');
    expect(result.brief.whyItMatters).toContain('natal Ascendant');
  });

  it('keeps same-sky evidence fixed while Core and Mask shape the framing', () => {
    const sky = [
      event('Mars', 'Square', 'Moon', 76, [
        { name: 'family', impact: 75, valence: -0.8 },
      ]),
    ];
    const first = buildOracle({ events: sky, coreType: 'ENFP', maskType: 'ISTJ' });
    const second = buildOracle({ events: sky, coreType: 'ISTJ', maskType: 'ENFP' });

    expect({ ...first.packet.risk, generatedAt: '' }).toEqual({
      ...second.packet.risk,
      generatedAt: '',
    });
    expect(first.packet.intensity).toBe(second.packet.intensity);
    expect(first.brief.evidence).toEqual(second.brief.evidence);
    expect(first.brief.whatHappening).toBe(second.brief.whatHappening);
    expect(first.brief.whyItMatters).not.toBe(second.brief.whyItMatters);
    expect(first.brief.move).toMatch(/^Priority:/);
    expect(second.brief.move).toMatch(/^Keep it gentle:/);
  });
});
