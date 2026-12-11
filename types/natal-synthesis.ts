import type { ChartEvidencePacket } from '@/types/chart-evidence';

export type NatalClaimKind = 'placement' | 'calculated-point' | 'aspect' | 'configuration' | 'distribution' | 'structural';
export type NatalClaimStrength = 'strong' | 'moderate' | 'supporting';
export type NatalClaimRelationship = 'reinforces' | 'tensions' | 'qualifies';

export interface NatalInterpretiveClaim {
  id: string;
  kind: NatalClaimKind;
  title: string;
  statement: string;
  strength: NatalClaimStrength;
  evidenceIds: string[];
}

export interface NatalClaimRelationshipRecord {
  claimA: string;
  claimB: string;
  relationship: NatalClaimRelationship;
  explanation: string;
  evidenceIds: string[];
}

export interface NatalSynthesis {
  version: '1.0.0';
  method: 'deterministic-evidence-synthesis';
  summary: string;
  claims: NatalInterpretiveClaim[];
  relationships: NatalClaimRelationshipRecord[];
  limitations: string[];
  provenance: ChartEvidencePacket['provenance'];
  coverage: ChartEvidencePacket['coverage'];
  integrityIssueCount: number;
}
