import type { ChartEvidencePacket } from '@/types/chart-evidence';
import { synthesizeNatalChart } from '@/lib/astrology/natal-synthesis';
import type { ReturnChartKind, ReturnChartSynthesis } from '@/types/return-synthesis';

export function synthesizeReturnChart(
  packet: ChartEvidencePacket,
  kind: ReturnChartKind,
  returnDate: string,
  returnTime: string,
): ReturnChartSynthesis {
  const base = synthesizeNatalChart(packet);
  const label = kind === 'solar-return' ? 'Solar Return' : 'Lunar Return';
  const cycle = kind === 'solar-return' ? 'annual' : 'lunar-cycle';
  const limitations = [...base.limitations];

  limitations.push(
    'Return-chart houses and angles use the coordinates supplied to the calculation; the current API does not separately capture a return-location choice.',
    'Birth-time UTC conversion uses the browser timezone rules at the entered birth datetime. If the birthplace is in a different timezone from the browser, the current input contract cannot guarantee the correct UTC conversion.',
  );

  const summary = base.claims.length
    ? `${label} (${returnDate} ${returnTime} UTC): the strongest validated symbolic signals for this ${cycle} chart are ${base.claims.slice(0, 4).map((claim) => claim.title).join('; ')}. These describe the return chart's symbolic structure, not certain events or established psychological facts.${limitations.length ? ` Limits: ${limitations.join(' ')}` : ''}`
    : `${label} (${returnDate} ${returnTime} UTC): there is not enough validated return-chart evidence to produce a synthesis.${limitations.length ? ` ${limitations.join(' ')}` : ''}`;

  return {
    version: '1.0.0',
    kind,
    method: 'deterministic-evidence-synthesis',
    returnDate,
    returnTime,
    timeZone: 'UTC',
    summary,
    claims: base.claims,
    relationships: base.relationships,
    limitations,
    provenance: base.provenance,
    coverage: base.coverage,
    integrityIssueCount: base.integrityIssueCount,
  };
}
