# Local Application Recovery Merge

**Date:** 2026-12-09
**Target branch lineage:** merlin/personal-oracle-integration
**Recovery source:** local main snapshot 6f049633370a8190fad3c79b76c702b8387cb17a
**Remote integration parent:** 237456c17388b172b1de9f9333dc4f5bfdc3b8c6

## Recovery decision

The local application tree is the recovery baseline. The integration branch had been created from clean-main, an isolated older history. Rather than merge the unrelated histories or overwrite the local application with the older dashboard snapshot, this recovery branch is a child of the remote integration branch and restores the current local application tree on top of it.

The local tree includes the newer Weather / Forecast / You dashboard, the existing Life Weather engine, Future Sight, Today Brief, current chart and personality services, and their associated tests.

## Preserve the existing local Today Oracle

The local application already has a more extensive Today Oracle implementation under lib/atmosphere/today-oracle/:

- Structured facts in facts.ts
- Theme merging and selection in meaning.ts and novelty.ts
- Synthesis and four-slot copy in synthesis.ts and headline.ts
- Local move continuity through useTodayMoveMemory and novelty.ts
- Dashboard presentation through TodayWeatherBrief

That implementation and its regression tests are retained. The simpler duplicate compose.ts, memory.ts, and TodayOracleCard.tsx from the isolated integration snapshot are not overlaid on top of the local engine. The Phase 2B commits remain in this branch's ancestry; their Life Risk / atmosphere contracts are retained where compatible with the local tree.

## Persona-neutral weather path

The dashboard's atmosphere request now explicitly requests persona-neutral computation.

- /api/atmosphere omits Core/Mask MBTI inputs and user-specific resonance weights from the scoring path.
- It bypasses personal pattern profile and calibration modifiers for the neutral packet.
- Storm and forecast calculations used by that packet receive no MBTI or user resonance context.
- It skips optional LLM rationale enhancement on the neutral packet.
- /api/pressure-window also supports the explicit personaNeutral flag and bypasses MBTI and resonance weighting.
- The client fallback packet uses the neutral pressure result only; personalized forecast and storm data are not fed back into fallback weather scoring.

Core/Mask remain available to the Today Oracle's personal framing and move selection. They must not change the underlying sky evidence or weather risk scores.

## Excluded local artifacts

The recovery does not import local runtime databases, .dropstone data, .cache TTS artifacts, MCP tool-definition dumps, private agent handoff exports, downloaded website bundles, experimental chart archives, or backup ZIPs. No database file was copied, no migration was run, and no deployment was performed.

## Verification

- Today Oracle + Life Risk suites: 33 tests passed.
- Today Weather Brief presentation suite: 5 tests passed.
- TypeScript: npx tsc --noEmit --incremental false --pretty false passed after correcting two pre-existing horizon-curve.ts type errors.
- git diff --check: clean after staged recovery changes.
- Full Jest suite was attempted but exceeded the Folder Portal command's 30-second execution limit; it is not reported as passing.