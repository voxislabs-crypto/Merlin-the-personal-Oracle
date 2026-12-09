import type { LifeRiskDomain } from '@/lib/atmosphere/types';

export type TodayOracleThemeId =
  | 'emotional-restraint'
  | 'emotional-heat'
  | 'communication-friction'
  | 'communication-opening'
  | 'identity-pressure'
  | 'relationship-value'
  | 'action-block'
  | 'action-surge'
  | 'structure-duty'
  | 'expansion-opening'
  | 'sudden-shift'
  | 'fog-clarity'
  | 'power-dynamics'
  | 'home-mood'
  | 'general-signal'
  | 'neutral';

export type TodayOraclePolarity = 'supportive' | 'challenging' | 'mixed' | 'neutral';
export type TodayOracleIntervention = 'active' | 'small' | 'none';
export type TodayOracleEvidenceKind = 'support' | 'friction' | 'mixed';

export interface TodayOracleEvidence {
  key: string;
  display: string;
  transiting: string;
  aspect: string;
  natal: string;
  orbDeg: number | null;
  score: number;
  kind: TodayOracleEvidenceKind;
  phase?: 'building' | 'peaking' | 'releasing';
  daysToPeak?: number;
  domains: LifeRiskDomain[];
}

export interface TodayMoveMemory {
  date: string;
  themeId: TodayOracleThemeId;
  factKey: string;
  move: string;
}

export interface TodayOracleBrief {
  date: string;
  whatHappening: string;
  whyItMatters: string;
  howToRide: string;
  move: string;
  themeId: TodayOracleThemeId;
  themeLabel: string;
  leadFactKey: string | null;
  polarity: TodayOraclePolarity;
  domains: LifeRiskDomain[];
  evidence: TodayOracleEvidence[];
  confidence: number;
  intervention: TodayOracleIntervention;
  carriedOver: boolean;
}
