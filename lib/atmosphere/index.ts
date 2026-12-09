export { assembleAtmosphereInput } from '@/lib/atmosphere/assemble-input';
export { adaptAtmosphereSources } from '@/lib/atmosphere/adapters';
export { computeAtmosphere } from '@/lib/atmosphere/compute';
export { composeTodayOracle } from '@/lib/atmosphere/today-oracle/compose';
export { readTodayMoveMemory, writeTodayMoveMemory } from '@/lib/atmosphere/today-oracle/memory';
export type {
  TodayMoveMemory,
  TodayOracleBrief,
  TodayOracleEvidence,
  TodayOracleEvidenceKind,
  TodayOracleIntervention,
  TodayOraclePolarity,
  TodayOracleThemeId,
} from '@/lib/atmosphere/today-oracle/types';
export { buildAtmosphereConfluenceSignals, computeAtmosphereConfluence } from '@/lib/atmosphere/confluence';
export {
  computeLifeRisk,
  buildLifeRiskHorizon,
  emphasizeHorizonWinner,
  formatHorizonTooltip,
  horizonHasUnscored,
  isHorizonFlowWindow,
  lifeRiskLevelPresentation,
  type ComputeLifeRiskInput,
} from '@/lib/atmosphere/life-risk';
export type * from '@/lib/atmosphere/types';
