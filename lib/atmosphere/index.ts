export { assembleAtmosphereInput } from '@/lib/atmosphere/assemble-input';
export { adaptAtmosphereSources } from '@/lib/atmosphere/adapters';
export { computeAtmosphere } from '@/lib/atmosphere/compute';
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
