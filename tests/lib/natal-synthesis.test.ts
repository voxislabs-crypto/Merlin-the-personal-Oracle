import { synthesizeNatalChart } from '@/lib/astrology/natal-synthesis';
import type { ChartEvidencePacket } from '@/types/chart-evidence';

function packet(overrides: Partial<ChartEvidencePacket> = {}): ChartEvidencePacket {
  return {
    versions: { schema: '1', engine: '1', rankingModel: 'v1-heuristic-salience' },
    rankingSemantics: 'Heuristic chart salience; not psychological certainty.',
    provenance: {
      calculationSource: 'swiss-real',
      reliability: 'high',
      birthDate: '1983-08-14',
      hasBirthTime: true,
      birthTimeStatus: 'available',
      locationStatus: 'available',
    },
    evidence: [
      {
        id: 'placement:Sun',
        category: 'planetary-placement',
        facts: { planet: 'Sun', longitude: 120, sign: 'Leo', degree: 0, minute: 0 },
        sourceRefs: [],
        reliability: 'high',
        calculationReliability: 'high',
        methodReliability: 'high',
        ranking: { score: 80, strength: 'strong', reasons: [] },
      },
      {
        id: 'placement:Moon',
        category: 'planetary-placement',
        facts: { planet: 'Moon', longitude: 210, sign: 'Scorpio', degree: 0, minute: 0 },
        sourceRefs: [],
        reliability: 'high',
        calculationReliability: 'high',
        methodReliability: 'high',
        ranking: { score: 70, strength: 'moderate', reasons: [] },
      },
      {
        id: 'aspect:Sun:Moon:Square',
        category: 'aspect',
        facts: { planet1: 'Sun', planet2: 'Moon', type: 'Square', orb: 1.2 },
        sourceRefs: [],
        reliability: 'high',
        calculationReliability: 'high',
        methodReliability: 'high',
        ranking: { score: 65, strength: 'moderate', reasons: [] },
      },
    ],
    coverage: [],
    integrityIssues: [],
    ...overrides,
  };
}

describe('synthesizeNatalChart', () => {
  it('is deterministic and traces every claim to validated evidence', () => {
    const input = packet();
    const first = synthesizeNatalChart(input);
    const second = synthesizeNatalChart(input);
    expect(first).toEqual(second);
    expect(first.claims.length).toBe(3);
    for (const claim of first.claims) {
      expect(claim.evidenceIds.length).toBeGreaterThan(0);
      expect(claim.evidenceIds.every((id) => input.evidence.some((record) => record.id === id))).toBe(true);
    }
  });

  it('preserves provenance limitations and integrity warnings', () => {
    const result = synthesizeNatalChart(packet({
      provenance: {
        calculationSource: 'mock-fallback',
        reliability: 'low',
        birthDate: '1983-08-14',
        hasBirthTime: false,
        birthTimeStatus: 'missing',
        locationStatus: 'missing',
      },
      integrityIssues: [{ code: 'aspect-invalid', detail: 'Rejected malformed aspect.' }],
      coverage: [{ field: 'houses-and-angles', status: 'not-provided', reason: 'No location.' }],
    }));
    expect(result.limitations.join(' ')).toContain('mock-fallback');
    expect(result.limitations.join(' ')).toContain('Birth time');
    expect(result.limitations.join(' ')).toContain('integrity issue');
    expect(result.integrityIssueCount).toBe(1);
  });

  it('synthesizes validated South Node and Chiron calculated points', () => {
    const input = packet({
      evidence: [
        {
          id: 'point:South Node',
          category: 'calculated-point',
          facts: { point: 'South Node', longitude: 210, sign: 'Scorpio', degree: 0, minute: 0, house: 2 },
          sourceRefs: [],
          reliability: 'high',
          calculationReliability: 'high',
          methodReliability: 'high',
          ranking: { score: 60, strength: 'moderate', reasons: [] },
        },
        {
          id: 'point:Chiron',
          category: 'calculated-point',
          facts: { point: 'Chiron', longitude: 150, sign: 'Virgo', degree: 0, minute: 0, house: 11 },
          sourceRefs: [],
          reliability: 'high',
          calculationReliability: 'high',
          methodReliability: 'high',
          ranking: { score: 55, strength: 'moderate', reasons: [] },
        },
      ],
    });

    const result = synthesizeNatalChart(input);
    expect(result.claims).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'point:South Node', kind: 'calculated-point', evidenceIds: ['point:South Node'] }),
      expect.objectContaining({ id: 'point:Chiron', kind: 'calculated-point', evidenceIds: ['point:Chiron'] }),
    ]));
    expect(result.claims.find((claim) => claim.id === 'point:South Node')?.statement).toContain('familiar patterns');
    expect(result.claims.find((claim) => claim.id === 'point:Chiron')?.statement).toContain('wounding, adaptation, and repair');
  });

  it('preserves every currently extracted evidence category in the synthesis', () => {
    const structuralEvidence = [
      {
        id: 'angle:ascendant', category: 'angle',
        facts: { angle: 'Ascendant', longitude: 0, sign: 'Aries', degree: 0, minute: 0 },
      },
      {
        id: 'dignity:Venus:domicile', category: 'dignity',
        facts: { planet: 'Venus', sign: 'Libra', degree: 10, type: 'domicile', score: 5 },
      },
      {
        id: 'emphasis:angular-houses', category: 'angular-emphasis',
        facts: { placements: [{ planet: 'Sun', house: 10 }] },
      },
      {
        id: 'retrograde:Mercury', category: 'retrograde',
        facts: { planet: 'Mercury', sign: 'Virgo', degree: 12, house: 6 },
      },
      {
        id: 'midpoint:Sun:Moon', category: 'midpoint',
        facts: { point1: 'Sun', point2: 'Moon', position: 150, sign: 'Virgo', degree: 0, minute: 0, aspects: [{ planet: 'Mars', aspect: 'Square', orb: 1, influence: 'negative' }] },
      },
      {
        id: 'fixed-star:Regulus:Sun', category: 'fixed-star',
        facts: { star: 'Regulus', position: 150, constellation: 'Leo', magnitude: 1.35, nature: ['Mars', 'Jupiter'], planet: 'Sun', difference: 0.5, aspectType: 'Conjunction' },
      },
      {
        id: 'karmic:North Node', category: 'karmic-indicator',
        facts: { type: 'North Node', position: 150, sign: 'Virgo', house: 10, aspects: [{ planet: 'Sun', aspect: 'Conjunction', orb: 1 }] },
      },
    ].map((record) => ({
      ...record,
      sourceRefs: [],
      reliability: 'high',
      calculationReliability: 'high',
      methodReliability: 'high',
      ranking: { score: 50, strength: 'supporting', reasons: [] },
    })) as unknown as ChartEvidencePacket['evidence'];

    const input = packet({ evidence: structuralEvidence });
    const result = synthesizeNatalChart(input);
    expect(result.claims).toHaveLength(structuralEvidence.length);
    expect(result.claims.every((claim) => claim.kind === 'structural')).toBe(true);
    expect(result.claims.flatMap((claim) => claim.evidenceIds).sort()).toEqual(
      structuralEvidence.map((record) => record.id).sort(),
    );
    expect(result.claims.find((claim) => claim.title === 'North Node indicator')?.statement).toContain('no claim about fate');
    expect(result.claims.find((claim) => claim.title === 'Regulus / Sun')?.statement).toContain('source data');
  });

  it('retains contrasting aspect signals as explicit relationships', () => {
    const input = packet({
      evidence: [
        {
          id: 'aspect:Sun:Moon:Square', category: 'aspect',
          facts: { planet1: 'Sun', planet2: 'Moon', type: 'Square', orb: 1 },
          sourceRefs: [], reliability: 'high', calculationReliability: 'high', methodReliability: 'high',
          ranking: { score: 80, strength: 'strong', reasons: [] },
        },
        {
          id: 'aspect:Sun:Mercury:Trine', category: 'aspect',
          facts: { planet1: 'Sun', planet2: 'Mercury', type: 'Trine', orb: 2 },
          sourceRefs: [], reliability: 'high', calculationReliability: 'high', methodReliability: 'high',
          ranking: { score: 70, strength: 'moderate', reasons: [] },
        },
      ],
    });
    const result = synthesizeNatalChart(input);
    expect(result.relationships).toEqual([
      expect.objectContaining({ relationship: 'qualifies', evidenceIds: ['aspect:Sun:Moon:Square', 'aspect:Sun:Mercury:Trine'] }),
    ]);
  });

  it('produces chart-specific claims rather than a shared generic reading', () => {
    const first = synthesizeNatalChart(packet());
    const second = synthesizeNatalChart(packet({
      evidence: [{
        id: 'placement:Sun', category: 'planetary-placement',
        facts: { planet: 'Sun', longitude: 300, sign: 'Aquarius', degree: 0, minute: 0 },
        sourceRefs: [], reliability: 'high', calculationReliability: 'high', methodReliability: 'high',
        ranking: { score: 80, strength: 'strong', reasons: [] },
      }],
    }));
    expect(first.claims[0].statement).not.toBe(second.claims[0].statement);
    expect(first.summary).not.toBe(second.summary);
  });

  it('marks multiple friction-oriented contacts to the same factor as tension', () => {
    const input = packet({
      evidence: [
        {
          id: 'aspect:Sun:Moon:Square', category: 'aspect',
          facts: { planet1: 'Sun', planet2: 'Moon', type: 'Square', orb: 1 },
          sourceRefs: [], reliability: 'high', calculationReliability: 'high', methodReliability: 'high',
          ranking: { score: 80, strength: 'strong', reasons: [] },
        },
        {
          id: 'aspect:Sun:Mercury:Opposition', category: 'aspect',
          facts: { planet1: 'Sun', planet2: 'Mercury', type: 'Opposition', orb: 2 },
          sourceRefs: [], reliability: 'high', calculationReliability: 'high', methodReliability: 'high',
          ranking: { score: 70, strength: 'moderate', reasons: [] },
        },
      ],
    });
    expect(synthesizeNatalChart(input).relationships[0].relationship).toBe('tensions');
  });
});
