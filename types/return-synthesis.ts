import type { ChartEvidencePacket } from '@/types/chart-evidence';
import type {
  NatalClaimRelationshipRecord,
  NatalInterpretiveClaim,
} from '@/types/natal-synthesis';

export type ReturnChartKind = 'solar-return' | 'lunar-return';

export interface ReturnChartSynthesis {
  version: '1.0.0';
  kind: ReturnChartKind;
  method: 'deterministic-evidence-synthesis';
  returnDate: string;
  returnTime: string;
  timeZone: 'UTC';
  summary: string;
  claims: NatalInterpretiveClaim[];
  relationships: NatalClaimRelationshipRecord[];
  limitations: string[];
  provenance: ChartEvidencePacket['provenance'];
  coverage: ChartEvidencePacket['coverage'];
  integrityIssueCount: number;
}
