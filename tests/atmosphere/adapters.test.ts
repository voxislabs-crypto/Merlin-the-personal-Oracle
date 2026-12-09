import { adaptAtmosphereSources } from '@/lib/atmosphere/adapters';
import type { AtmospherePressureWindowSource } from '@/lib/atmosphere/types';

const TODAY = '2026-08-22';

function neutralPressureWindow(): AtmospherePressureWindowSource {
  const event = {
    eventId: 'mars-square-moon',
    scores: { intensity: 70, confidence: 0.8, volatility: 0.5 },
    transit: { transitingPlanet: 'Mars', natalPlanet: 'Moon', aspect: 'Square' },
    timing: {
      phase: 'building' as const,
      startsAt: `${TODAY}T00:00:00.000Z`,
      peakAt: `${TODAY}T12:00:00.000Z`,
      endsAt: `${TODAY}T23:00:00.000Z`,
      daysToPeak: 0,
    },
    domains: [{ name: 'family' as const, impact: 0.7, valence: -0.5 }],
    narrative: { whisper: 'Emotional heat may rise before it settles.' },
    explanation: { mbtiModifier: 1.15, learnedAdjustment: 0.1 },
    mbtiLens: { bestMove24h: 'Use persona-specific copy only in the display layer.' },
  };

  return {
    timezoneOffsetHours: 0,
    personaNeutral: true,
    explainability: {
      globalPressure: 70,
      confidence: 80,
      topDrivers: [],
      windowStartIso: '',
      windowEndIso: '',
      weightingBreakdown: {},
      personalizationBreakdown: {},
      domainScores: [],
      archetypes: [],
      safety: { grounding: [], caution: [], agency: [] },
    },
    predictive: {
      generatedAt: `${TODAY}T00:00:00.000Z`,
      windowDays: 7,
      events: [event],
      lunarTiming: {
        phase: 'Last Quarter',
        illumination: 0.4,
        actionBias: 'review',
        isVoidOfCourse: false,
        guidance: 'Review before pushing forward.',
      },
      progressedMoon: {
        sign: 'Scorpio',
        degree: 14,
        yearsProgressed: 42,
        emphasis: ['family', 'health'],
      },
    },
  };
}

describe('adaptAtmosphereSources', () => {
  it('uses only explicitly persona-neutral pressure data and strips unsafe source copy', () => {
    const adapted = adaptAtmosphereSources({
      date: TODAY,
      pressureWindow: neutralPressureWindow(),
      forecast: {
        date: TODAY,
        summary: 'A deterministic forecast summary.',
        planetaryHighlights: ['Mars square natal Moon'],
        day_rating: 'red',
        moonPhase: 'Last Quarter',
        moonSign: 'Virgo',
      },
      storms: [
        {
          date: TODAY,
          title: 'Mars square Moon',
          intensity: 'moderate',
          intensityScore: 6,
          transitingPlanet: 'Mars',
          natalPlanet: 'Moon',
          aspect: 'Square',
          lifeArea: 'Emotional Wellbeing',
          phase: 'peak',
          description: 'Randomized storm copy must not affect risk.',
          navigation: 'Persona-specific navigation must not affect risk.',
          personalityReaction: 'Persona reaction must not affect risk.',
        },
      ],
      transits: [
        {
          transitingPlanet: 'Mars',
          transitingSign: 'Cancer',
          natalPlanet: 'Moon',
          natalSign: 'Aries',
          aspect: 'Square',
          orb: 1.2,
          exact: false,
          description: 'Transit copy must stay out of scoring.',
        },
      ],
    });

    expect(adapted.input.predictive?.events?.[0].domains).toEqual([
      { name: 'family', impact: 0.7, valence: -0.5 },
    ]);
    expect(adapted.input.forecast).toEqual({
      summary: 'A deterministic forecast summary.',
      planetaryHighlights: ['Mars square natal Moon'],
    });
    expect(adapted.input.forecast).not.toHaveProperty('day_rating');
    expect(adapted.input.predictive?.events?.[0]).not.toHaveProperty('mbtiLens');
    expect(adapted.input.predictive?.events?.[0]).not.toHaveProperty('explanation');
    expect(adapted.input.storms?.storms?.[0]).not.toHaveProperty('description');
    expect(adapted.input.storms?.storms?.[0]).not.toHaveProperty('navigation');
    expect(adapted.context.currentTransits[0]).not.toHaveProperty('description');
  });

  it('does not consume pressure scores without the persona-neutral marker', () => {
    const pressureWindow = neutralPressureWindow();
    pressureWindow.personaNeutral = false;

    const adapted = adaptAtmosphereSources({ date: TODAY, pressureWindow });

    expect(adapted.input.explainability).toBeNull();
    expect(adapted.input.predictive).toBeNull();
  });

  it('omits synthetic dashboard streak check-ins but uses a real same-day check-in', () => {
    const adapted = adaptAtmosphereSources({
      date: TODAY,
      checkins: [
        {
          createdAt: `${TODAY}T12:00:00.000Z`,
          mood: 6,
          stress: 5,
          energy: 6,
          confidence: 6,
          notes: 'Auto check-in from dashboard streak refresh.',
        },
        {
          createdAt: `${TODAY}T15:00:00.000Z`,
          mood: 8,
          stress: 3,
          energy: 7,
          confidence: null,
          notes: 'User-entered check-in.',
        },
      ],
    });

    expect(adapted.input.realityCheck?.checkin).toEqual({
      mood: 8,
      stress: 3,
      energy: 7,
      confidence: null,
    });

    const onlyAutomatic = adaptAtmosphereSources({
      date: TODAY,
      checkins: [
        {
          createdAt: `${TODAY}T12:00:00.000Z`,
          mood: 6,
          stress: 5,
          energy: 6,
          confidence: 6,
          notes: 'Auto check-in from dashboard streak refresh.',
        },
      ],
    });
    expect(onlyAutomatic.input.realityCheck).toBeNull();
  });

  it('keeps Core and Mask outside the weather calculation inputs', () => {
    const pressureWindow = neutralPressureWindow();
    const snapshot = {
      date: TODAY,
      pressureWindow,
      personality: {
        firmware: {
          label: 'Core',
          sublabel: 'Inner drive',
          mbtiType: 'INTJ',
          confidence: 80,
          archetype: 'Strategist',
          description: 'Core profile.',
        },
        hardware: {
          label: 'Mask',
          sublabel: 'Outer style',
          mbtiType: 'ENFP',
          confidence: 70,
          archetype: 'Catalyst',
          description: 'Mask profile.',
        },
      },
    };

    const first = adaptAtmosphereSources(snapshot);
    const second = adaptAtmosphereSources({
      ...snapshot,
      personality: {
        firmware: { ...snapshot.personality.firmware, mbtiType: 'ISTJ' },
        hardware: { ...snapshot.personality.hardware, mbtiType: 'ENTP' },
      },
    });

    expect(first.input).toEqual(second.input);
    expect(first.context.core?.mbtiType).toBe('INTJ');
    expect(first.context.mask?.mbtiType).toBe('ENFP');
    expect(second.context.core?.mbtiType).toBe('ISTJ');
    expect(second.context.mask?.mbtiType).toBe('ENTP');
  });

  it('ignores a forecast generated for a different calendar day', () => {
    const adapted = adaptAtmosphereSources({
      date: TODAY,
      forecast: {
        date: '2026-08-23',
        summary: 'Future date summary.',
        planetaryHighlights: ['Future transit'],
        day_rating: 'green',
        moonPhase: 'New Moon',
        moonSign: 'Virgo',
      },
    });

    expect(adapted.input.forecast).toBeNull();
    expect(adapted.input.moonPhase).toBeUndefined();
    expect(adapted.input.moonSign).toBeUndefined();
  });
});
