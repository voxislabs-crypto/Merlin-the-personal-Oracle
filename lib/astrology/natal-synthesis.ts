import type { ChartEvidencePacket, ChartEvidenceRecord } from '@/types/chart-evidence';
import type {
  NatalClaimRelationshipRecord,
  NatalInterpretiveClaim,
  NatalSynthesis,
} from '@/types/natal-synthesis';

const PLANET_FUNCTIONS: Record<string, string> = {
  Sun: 'identity, vitality, and conscious direction',
  Moon: 'emotional needs, instinct, and familiar patterns',
  Mercury: 'thinking, learning, and communication',
  Venus: 'values, attraction, and relating',
  Mars: 'initiative, assertion, and conflict response',
  Jupiter: 'growth, belief, and opportunity',
  Saturn: 'responsibility, limits, and durable structure',
  Uranus: 'change, autonomy, and experimentation',
  Neptune: 'imagination, ideals, and ambiguity',
  Pluto: 'power, compulsion, and deep transformation',
  Chiron: 'wounding, adaptation, and repair',
  'North Node': 'developmental direction in the chart’s symbolic framework',
  'South Node': 'familiar patterns in the chart’s symbolic framework',
};

const SIGN_QUALITIES: Record<string, string> = {
  Aries: 'direct, initiating, and action-oriented',
  Taurus: 'steady, sensory, and oriented toward continuity',
  Gemini: 'curious, communicative, and adaptable',
  Cancer: 'protective, responsive, and oriented toward belonging',
  Leo: 'expressive, creative, and visibility-oriented',
  Virgo: 'analytical, discriminating, and service-oriented',
  Libra: 'relational, balancing, and fairness-oriented',
  Scorpio: 'intense, investigative, and transformative',
  Sagittarius: 'exploratory, meaning-seeking, and expansive',
  Capricorn: 'structured, pragmatic, and responsibility-oriented',
  Aquarius: 'experimental, collective, and independence-oriented',
  Pisces: 'imaginative, receptive, and compassion-oriented',
};

const ASPECT_MEANINGS: Record<string, string> = {
  Conjunction: 'concentrates or blends the functions involved',
  Sextile: 'symbolizes an available but not automatic avenue of cooperation',
  Square: 'symbolizes friction that may require adjustment',
  Trine: 'symbolizes comparatively easy flow between the functions',
  Opposition: 'symbolizes polarity that calls for awareness and integration',
};

function strength(record: ChartEvidenceRecord): NatalInterpretiveClaim['strength'] {
  return record.ranking.strength;
}

function placementClaim(record: ChartEvidenceRecord): NatalInterpretiveClaim | null {
  if (record.category !== 'planetary-placement') return null;
  const f = record.facts;
  const fn = PLANET_FUNCTIONS[f.planet];
  if (!fn) return null;
  const signQuality = SIGN_QUALITIES[f.sign] ?? 'the symbolic qualities associated with the sign';
  const houseText = f.house ? ` The placement is assigned to house ${f.house}.` : '';
  return {
    id: `placement:${f.planet}`,
    kind: 'placement',
    title: `${f.planet} in ${f.sign}`,
    statement: `${f.planet} represents ${fn}; in ${f.sign}, that function is expressed in a ${signQuality} style.${houseText}`,
    strength: strength(record),
    evidenceIds: [record.id],
  };
}

function calculatedPointClaim(record: ChartEvidenceRecord): NatalInterpretiveClaim | null {
  if (record.category !== 'calculated-point') return null;
  const f = record.facts;
  const fn = PLANET_FUNCTIONS[f.point];
  if (!fn || !['North Node', 'South Node', 'Chiron'].includes(f.point)) return null;
  const signQuality = SIGN_QUALITIES[f.sign] ?? 'the symbolic qualities associated with the sign';
  const houseText = f.house ? ` The point is assigned to house ${f.house}.` : '';
  return {
    id: `point:${f.point}`,
    kind: 'calculated-point',
    title: `${f.point} in ${f.sign}`,
    statement: `${f.point} represents ${fn}; in ${f.sign}, that theme is expressed through a ${signQuality} symbolic style.${houseText}`,
    strength: strength(record),
    evidenceIds: [record.id],
  };
}

function aspectClaim(record: ChartEvidenceRecord): NatalInterpretiveClaim | null {
  if (record.category !== 'aspect') return null;
  const f = record.facts;
  const left = PLANET_FUNCTIONS[f.planet1];
  const right = PLANET_FUNCTIONS[f.planet2];
  const meaning = ASPECT_MEANINGS[f.type];
  if (!left || !right || !meaning) return null;
  const orbText = typeof f.orb === 'number' ? ` (orb ${f.orb.toFixed(2)}°)` : '';
  return {
    id: `aspect:${[f.planet1, f.planet2].sort().join(':')}:${f.type}`,
    kind: 'aspect',
    title: `${f.planet1} ${f.type} ${f.planet2}`,
    statement: `The connection between ${f.planet1} (${left}) and ${f.planet2} (${right}) ${meaning}.${orbText}`,
    strength: strength(record),
    evidenceIds: [record.id],
  };
}

function configurationClaim(record: ChartEvidenceRecord): NatalInterpretiveClaim | null {
  if (record.category !== 'configuration') return null;
  const f = record.facts;
  if (f.verification !== 'verified') return null;
  return {
    id: `configuration:${f.type}:${[...f.planets].sort().join(':')}`,
    kind: 'configuration',
    title: f.type,
    statement: `A validated ${f.type} links ${f.planets.join(', ')}. This configuration is treated as a structural relationship among chart factors, not as a guaranteed personality trait or life outcome.`,
    strength: strength(record),
    evidenceIds: [record.id],
  };
}

function distributionClaim(record: ChartEvidenceRecord): NatalInterpretiveClaim | null {
  if (record.category !== 'element-distribution' && record.category !== 'modality-distribution') return null;
  const f = record.facts;
  if (!f.complete || f.sampleSize !== f.expectedSampleSize) return null;
  const counts = f.counts as Record<string, number>;
  const maximum = Math.max(...Object.values(counts));
  const leaders = Object.entries(counts).filter(([, count]) => count === maximum).map(([name]) => name);
  const dimension = record.category === 'element-distribution' ? 'element' : 'modality';
  return {
    id: `distribution:${dimension}`,
    kind: 'distribution',
    title: `Chart ${dimension} distribution`,
    statement: `Among the ${f.sampleSize} factors included in this calculation, ${leaders.join(' and ')} ${leaders.length === 1 ? 'is' : 'are'} most represented. This is a descriptive count, not a standalone interpretation.`,
    strength: strength(record),
    evidenceIds: [record.id],
  };
}

/**
 * Retains validated evidence categories that do not yet have a reviewed
 * tradition-specific interpretive policy. These claims are deliberately
 * descriptive: preserving evidence is preferable to silently dropping it or
 * inventing a stronger symbolic meaning.
 */
function structuralClaim(record: ChartEvidenceRecord): NatalInterpretiveClaim | null {
  let title: string;
  let statement: string;

  switch (record.category) {
    case 'angle': {
      const f = record.facts;
      title = f.angle;
      statement = `${f.angle} is recorded at ${f.sign} ${f.degree}°${String(f.minute).padStart(2, '0')}′. This is a chart-structure reference; its interpretive treatment is not yet implemented in this synthesis.`;
      break;
    }
    case 'dignity': {
      const f = record.facts;
      title = `${f.planet}: ${f.type}`;
      statement = `${f.planet} has a supplied ${f.type} dignity record in ${f.sign} (source score ${f.score}). The score is preserved as supplied and is not independently recalculated here.`;
      break;
    }
    case 'angular-emphasis': {
      const placements = record.facts.placements;
      title = 'Angular-house emphasis';
      statement = `The evidence packet identifies ${placements.map((item) => `${item.planet} in house ${item.house}`).join(', ')} as angular placements. This is a descriptive grouping, not a standalone personality or outcome claim.`;
      break;
    }
    case 'retrograde': {
      const f = record.facts;
      title = `${f.planet} retrograde`;
      statement = `${f.planet} is marked retrograde in the supplied Swiss Ephemeris chart at ${f.sign} ${f.degree}°. Retrograde symbolism is not yet interpreted by this synthesis.`;
      break;
    }
    case 'midpoint': {
      const f = record.facts;
      const aspects = f.aspects.length
        ? ` Associated validated midpoint aspects: ${f.aspects.map((item) => `${item.planet} ${item.aspect} (orb ${item.orb.toFixed(2)}°)`).join(', ')}.`
        : ' No validated planetary aspects to this midpoint were supplied.';
      title = `${f.point1}/${f.point2} midpoint`;
      statement = `The validated midpoint of ${f.point1} and ${f.point2} is at ${f.sign} ${f.degree}°${String(f.minute).padStart(2, '0')}′.${aspects} Its tradition-specific interpretation is not yet implemented.`;
      break;
    }
    case 'fixed-star': {
      const f = record.facts;
      title = f.planet ? `${f.star} / ${f.planet}` : f.star;
      statement = `The validated fixed-star record identifies ${f.star} in ${f.constellation}${f.planet ? ` associated with ${f.planet}` : ''}${f.aspectType ? ` by a ${f.aspectType} association` : ''}. Catalogue nature labels: ${f.nature.join(', ')}. These labels are preserved as source data, not independently endorsed interpretation.`;
      break;
    }
    case 'karmic-indicator': {
      const f = record.facts;
      title = `${f.type} indicator`;
      statement = `The validated record places ${f.type} in ${f.sign}, house ${f.house}${f.aspects.length ? `, with supplied validated contacts: ${f.aspects.map((item) => `${item.planet} ${item.aspect} (orb ${item.orb.toFixed(2)}°)`).join(', ')}` : ''}. The legacy “karmic indicator” label is retained from the source contract; no claim about fate or a literal karmic mechanism is inferred.`;
      break;
    }
    default:
      return null;
  }

  return {
    id: `structural:${record.id}`,
    kind: 'structural',
    title,
    statement,
    strength: strength(record),
    evidenceIds: [record.id],
  };
}

function buildRelationships(claims: NatalInterpretiveClaim[], records: ChartEvidenceRecord[]): NatalClaimRelationshipRecord[] {
  const aspectClaims = claims.filter((claim) => claim.kind === 'aspect');
  const recordById = new Map(records.map((record) => [record.id, record]));
  const result: NatalClaimRelationshipRecord[] = [];
  for (let i = 0; i < aspectClaims.length; i += 1) {
    for (let j = i + 1; j < aspectClaims.length; j += 1) {
      const a = recordById.get(aspectClaims[i].evidenceIds[0]);
      const b = recordById.get(aspectClaims[j].evidenceIds[0]);
      if (!a || !b || a.category !== 'aspect' || b.category !== 'aspect') continue;
      const shared = [a.facts.planet1, a.facts.planet2].find((planet) =>
        planet === b.facts.planet1 || planet === b.facts.planet2,
      );
      if (!shared) continue;
      const hard = (type: string) => type === 'Square' || type === 'Opposition';
      const relationship = hard(a.facts.type) !== hard(b.facts.type)
        ? 'qualifies'
        : hard(a.facts.type) && hard(b.facts.type)
          ? 'tensions'
          : 'reinforces';
      result.push({
        claimA: aspectClaims[i].id,
        claimB: aspectClaims[j].id,
        relationship,
        explanation: relationship === 'qualifies'
          ? `The ${shared} participates in both a friction-oriented and a comparatively supportive aspect; neither should be interpreted in isolation.`
          : `The ${shared} participates in multiple aspects with similar broad geometric character; these signals reinforce a repeated chart emphasis without proving an outcome.`,
        evidenceIds: [a.id, b.id],
      });
    }
  }
  return result;
}

function buildLimitations(packet: ChartEvidencePacket): string[] {
  const limitations: string[] = [];
  if (packet.provenance.calculationSource !== 'swiss-real') {
    limitations.push(`Chart calculation source is ${packet.provenance.calculationSource}; treat derived interpretation as provisional.`);
  }
  if (packet.provenance.birthTimeStatus !== 'available') {
    limitations.push('Birth time is missing or invalid; time-sensitive angles and houses must not be treated as established.');
  }
  if (packet.provenance.locationStatus !== 'available') {
    limitations.push('Birth location is missing or invalid; house and angle interpretation is limited.');
  }
  if (packet.integrityIssues.length) {
    limitations.push(`${packet.integrityIssues.length} chart evidence integrity issue(s) were recorded; rejected evidence is excluded from claims.`);
  }
  const incomplete = packet.coverage.filter((item) =>
    ['partial', 'not-provided', 'rejected', 'unreliable'].includes(item.status),
  );
  if (incomplete.length) {
    limitations.push(`Evidence coverage is incomplete for: ${incomplete.map((item) => item.field).join(', ')}.`);
  }
  return limitations;
}

export function synthesizeNatalChart(packet: ChartEvidencePacket): NatalSynthesis {
  const records = [...packet.evidence].sort((a, b) =>
    b.ranking.score - a.ranking.score || a.id.localeCompare(b.id),
  );
  const claims = records.flatMap((record) => {
    const claim = placementClaim(record)
      ?? calculatedPointClaim(record)
      ?? aspectClaim(record)
      ?? configurationClaim(record)
      ?? distributionClaim(record)
      ?? structuralClaim(record);
    return claim ? [claim] : [];
  });
  const relationships = buildRelationships(claims, records);
  const leadClaims = claims.slice(0, 4);
  const limitations = buildLimitations(packet);
  const summary = leadClaims.length
    ? `The chart’s strongest validated symbolic signals are: ${leadClaims.map((claim) => claim.title).join('; ')}. These describe astrological structure and interpretive themes, not established psychological facts or certain life outcomes.${limitations.length ? ` Important limits: ${limitations.join(' ')}` : ''}`
    : `There is not enough validated chart evidence to produce a natal synthesis.${limitations.length ? ` ${limitations.join(' ')}` : ''}`;
  return {
    version: '1.0.0',
    method: 'deterministic-evidence-synthesis',
    summary,
    claims,
    relationships,
    limitations,
    provenance: packet.provenance,
    coverage: packet.coverage,
    integrityIssueCount: packet.integrityIssues.length,
  };
}
