export type ChartCalculationSource = 'swiss-real' | 'mock-fallback' | 'unknown';
export type EvidenceReliability = 'high' | 'medium' | 'low' | 'unknown';
export type EvidenceStrength = 'strong' | 'moderate' | 'supporting';

export type ChartEvidenceCategory =
  | 'planetary-placement'
  | 'calculated-point'
  | 'angle'
  | 'aspect'
  | 'element-distribution'
  | 'modality-distribution'
  | 'dignity'
  | 'angular-emphasis'
  | 'configuration'
  | 'retrograde'
  | 'midpoint'
  | 'fixed-star'
  | 'karmic-indicator';

export interface PlanetPositionSourceRef {
  kind: 'planet-position';
  path: 'positions';
  planet: string;
  longitude: number;
  sign: string;
  degree: number;
  minute: number;
  retrograde?: boolean;
}

export interface HouseAssignmentSourceRef {
  kind: 'house-assignment';
  path: 'houses';
  planet: string;
  longitude: number;
  house: number;
  cuspLongitude: number;
  nextCuspLongitude: number;
}

export type ChartEvidenceSourceRef =
  | PlanetPositionSourceRef
  | HouseAssignmentSourceRef
  | {
      kind: 'derived-point';
      path: 'positions';
      point: 'South Node';
      derivedFrom: 'North Node';
      method: 'mean-node-antipode';
      longitude: number;
    }
  | {
      kind: 'angle';
      path: 'ascendant' | 'mc';
      name: 'Ascendant' | 'Midheaven';
      longitude: number;
      sign: string;
      degree: number;
      minute: number;
    }
  | {
      kind: 'aspect';
      path: 'aspects';
      planet1: string;
      planet1Longitude: number;
      planet2: string;
      planet2Longitude: number;
      aspect: string;
      orb?: number;
    }
  | {
      kind: 'dignity';
      path: 'positions.dignities';
      planet: string;
      type: string;
      score: number;
    }
  | {
      kind: 'configuration';
      path: 'aspectPatterns';
      type: string;
      planets: string[];
      strength: number;
    }
  | {
      kind: 'midpoint';
      path: 'midpoints';
      point1: string;
      point2: string;
      position: number;
    }
  | {
      kind: 'midpoint-aspect';
      path: 'midpoints.planetAspects';
      point1: string;
      point2: string;
      midpointPosition: number;
      planet: string;
      planetLongitude: number;
      aspect: string;
      orb: number;
    }
  | {
      kind: 'fixed-star';
      path: 'fixedStars';
      name: string;
      position: number;
      planet?: string;
      difference?: number;
    }
  | {
      kind: 'karmic-indicator';
      path: 'karmic';
      type: string;
      position: number;
      sign: string;
      house: number;
    };

export type EvidenceRankingRule =
  | 'baseline'
  | 'score-cap'
  | 'chart-ruler'
  | 'angular-house'
  | 'natal-integration'
  | 'luminary'
  | 'orb-proximity'
  | 'luminary-involvement'
  | 'distribution-separation'
  | 'dignity-score'
  | 'angular-count'
  | 'configuration-strength'
  | 'retrograde-status'
  | 'derived-chart-fact'
  | 'orb-unavailable';

export interface EvidenceRankingReason {
  rule: EvidenceRankingRule;
  detail: string;
  points?: number;
}

export interface ChartEvidenceFacts {
  'planetary-placement': {
    planet: string;
    longitude: number;
    sign: string;
    degree: number;
    minute: number;
    house?: number;
  };
  'calculated-point': {
    point: string;
    longitude: number;
    sign: string;
    degree: number;
    minute: number;
    house?: number;
  };
  angle: {
    angle: 'Ascendant' | 'Midheaven';
    longitude: number;
    sign: string;
    degree: number;
    minute: number;
  };
  aspect: {
    planet1: string;
    planet2: string;
    type: string;
    orb?: number;
    exact?: boolean;
    applying?: boolean;
    separating?: boolean;
    influence?: 'positive' | 'negative' | 'neutral';
  };
  'element-distribution': {
    counts: Record<'Fire' | 'Earth' | 'Air' | 'Water', number>;
    sampleSize: number;
    expectedSampleSize: number;
    complete: boolean;
    tiedForHighest: Array<'Fire' | 'Earth' | 'Air' | 'Water'>;
  };
  'modality-distribution': {
    counts: Record<'Cardinal' | 'Fixed' | 'Mutable', number>;
    sampleSize: number;
    expectedSampleSize: number;
    complete: boolean;
    tiedForHighest: Array<'Cardinal' | 'Fixed' | 'Mutable'>;
  };
  dignity: {
    planet: string;
    sign: string;
    degree: number;
    type: string;
    score: number;
  };
  'angular-emphasis': {
    placements: Array<{ planet: string; house: number }>;
  };
  configuration: {
    type: string;
    planets: string[];
    focalPlanet?: string;
    strength: number;
    quality: string;
    verification: 'verified';
  };
  retrograde: {
    planet: string;
    sign: string;
    degree: number;
    house?: number;
  };
  midpoint: {
    point1: string;
    point2: string;
    position: number;
    sign: string;
    degree: number;
    minute: number;
    aspects: Array<{ planet: string; aspect: string; orb: number; influence: string }>;
  };
  'fixed-star': {
    star: string;
    position: number;
    constellation: string;
    magnitude: number;
    nature: string[];
    planet?: string;
    difference?: number;
    aspectType?: string;
  };
  'karmic-indicator': {
    type: string;
    position: number;
    sign: string;
    house: number;
    aspects: Array<{ planet: string; aspect: string; orb: number }>;
  };
}

export interface ChartEvidenceRecordBase<Category extends ChartEvidenceCategory> {
  id: string;
  category: Category;
  facts: ChartEvidenceFacts[Category];
  sourceRefs: ChartEvidenceSourceRef[];
  /** @deprecated Use calculationReliability and methodReliability separately. */
  reliability: EvidenceReliability;
  calculationReliability: EvidenceReliability;
  methodReliability: EvidenceReliability;
  ranking: {
    score: number;
    strength: EvidenceStrength;
    reasons: EvidenceRankingReason[];
  };
}

export type ChartEvidenceRecord = {
  [Category in ChartEvidenceCategory]: ChartEvidenceRecordBase<Category>;
}[ChartEvidenceCategory];

export interface ChartEvidenceCoverage {
  field: string;
  status:
    | 'available'
    | 'partial'
    | 'reported-empty'
    | 'not-provided'
    | 'rejected'
    | 'unreliable'
    | 'excluded';
  reason: string;
  recordCounts?: {
    supplied: number;
    accepted: number;
    rejected: number;
    validated: number;
  };
  methodReliability?: EvidenceReliability;
}

export interface ChartEvidenceIntegrityIssue {
  code:
    | 'invalid-position'
    | 'inconsistent-position'
    | 'aspect-source-mismatch'
    | 'planet-alias-mismatch'
    | 'duplicate-position'
    | 'house-assignment-mismatch'
    | 'derived-source-mismatch'
    | 'aspect-invalid'
    | 'configuration-invalid'
    | 'midpoint-invalid'
    | 'midpoint-aspect-invalid'
    | 'fixed-star-invalid'
    | 'fixed-star-association-invalid'
    | 'house-geometry-invalid'
    | 'karmic-invalid'
    | 'karmic-aspect-invalid'
    | 'dignity-invalid';
  detail: string;
  source?: string;
}

export interface ChartEvidencePacket {
  versions: {
    schema: string;
    engine: string;
    rankingModel: 'v1-heuristic-salience';
  };
  rankingSemantics: 'Heuristic chart salience; not psychological certainty.';
  provenance: {
    calculationSource: ChartCalculationSource;
    reliability: EvidenceReliability;
    ephemeris?: string;
    birthDate: string;
    hasBirthTime: boolean;
    birthTimeStatus: 'available' | 'missing' | 'invalid';
    locationStatus: 'available' | 'missing' | 'invalid';
    houseSystem?: 'Placidus' | 'Whole Sign' | 'Equal';
    houseSystemSource?: 'declared' | 'inferred' | 'defaulted';
  };
  evidence: ChartEvidenceRecord[];
  coverage: ChartEvidenceCoverage[];
  integrityIssues: ChartEvidenceIntegrityIssue[];
}
