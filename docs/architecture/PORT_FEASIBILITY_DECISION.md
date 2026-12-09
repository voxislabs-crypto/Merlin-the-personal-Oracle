# Phase 2A — Port Feasibility Decision

**Checked:** 2026-12-09
**Branch:** `merlin/personal-oracle-integration`
**Baseline:** `origin/clean-main` at `726c2fef18a50a67d2f8fe4b37cda3a94fa5bd64`
**Compared:** `origin/today-move-compose` and `origin/today-brief-type-style`

## Decision basis

The candidate four-slot engine is deterministic and its unit tests express the
required evidence chain: **What → Why me → How to ride it → Today's move**.
Its output composition is separable from the candidate LLM polish. Its required
input, however, is not separable from Life Weather scoring: the Oracle reads an
`AtmospherePacket` and specifically depends on intensity, confluence, a
dominant driver, lunar context, and the scored `LifeRiskPacket`.

The current architecture supplies useful raw inputs, but not that packet.
Current predictive events expose timing, event domains, and valence at runtime,
and the dashboard already has pressure-window, forecast, storms, chart, and
Core/Mask state. The candidate `from-dashboard.ts` maps those sources into the
Life Weather scorer without requiring a second chart calculation. This
supports a bounded integration path, but it does not make the deterministic
scoring layer optional.

The existing pressure engine is not a substitute:

- Current `LifeDomain` has nine values; candidate Life Risk has six
  (`self`, `love`, `career`, `money`, `family`, `health`).
- Current `buildDomainScores` applies the same global pressure and drivers to
  every domain. It does not derive distinct friction and support from
  event-level impacts and valence.
- Candidate Oracle behavior needs support/friction windows, domain hits,
  timing, next peaks, and carryover facts. Current `ExplainabilityPacket`
  does not expose that contract.
- Current `PressureWindowData` types omit event timing, domains, volatility,
  and narrative risk/opportunity that its server response carries at runtime.
  Consuming those values requires an explicit typed adapter.
- Current `buildPredictiveTransitBundle` also applies an MBTI modifier to
  event intensity, and the dashboard supplies `mbtiType` to that calculation.
  The latest candidate removes that score modifier (`mbtiModifier = 1`) and
  uses Core/Mask only in the navigation lens. Candidate `from-dashboard.ts`
  does not remove a modifier already present in its pressure-window input.
  Reusing the current dashboard packet unchanged would therefore violate the
  candidate same-sky/different-framing invariant.

The candidate full API route is not the right selective-port boundary: its
closure is 81 files on the latest branch, with 11 source-identical, 26
available-but-drifted, and 44 absent from `clean-main`. The older candidate
route closure is 79 files. A narrower dashboard integration can reuse current
services while porting the deterministic packet producer and Oracle.

## Integration scope if approved

Port the deterministic Life Weather scoring contract that the four-slot
engine consumes, then connect it to current service outputs. Do not port the
whole candidate route or replace existing pressure, transit, chart, forecast,
storms, or personality semantics as part of this phase.

### Ordered dependency/integration sequence

1. **Freeze the adapter contract and local-date invariant.**
   - Add/narrow candidate `lib/atmosphere/types.ts` and the minimum
     `LifeRiskPacket`/Oracle input types. Keep candidate-only fields out of
     shared astrology types unless the current API needs them.
   - Add `lib/datetime/local-calendar.ts` or an equivalent existing local-day
     helper, and pass an explicit client date from the dashboard.
   - Decide whether packet pattern types and `DayRating` are kept; the
     four-slot engine does not read those fields directly, so they can be
     excluded from a minimal input contract.

2. **Adapt existing raw services without changing their calculations.**
   - Use current `usePressureWindow`/`/api/pressure-window` output, including
     predictive event timing, domains/valence, narrative, and calibration,
     through an explicit typed adapter.
   - Use current `useForecast`, `useStorms`, chart data, check-ins where
     supported, and `usePersonality` dual overlay.
   - The new card must receive persona-neutral event scores. Current pressure
     requests pass `mbtiType`, and current scoring uses it; latest candidate
     sets its score modifier to `1` and sends Core/Mask only to its lens. Use
     an isolated pressure request without `mbtiType` for this consumer, or
     obtain owner approval for a feature-scoped option that preserves existing
     defaults. Do not silently change existing pressure consumers.
   - Add explicit typed mappings for current response shapes. Do not assume
     the candidate predictor is a drop-in replacement: it changes the
     personality contract and adds a Mask parameter.
   - Candidate `lib/atmosphere/from-dashboard.ts` is a reference for this
     boundary, not a file to assume is compatible without compiling and
     testing it.

3. **Build the deterministic Life Weather packet.**
   Dependency-first candidate modules to evaluate/port:
   `lib/atmosphere/score-shape.ts`,
   `lib/atmosphere/intensity.ts`,
   `lib/atmosphere/confluence.ts`,
   `lib/atmosphere/reality-check.ts`,
   `lib/atmosphere/pattern-tags.ts` (or remove pattern output deliberately),
   `lib/atmosphere/headline.ts`,
   `lib/atmosphere/tone.ts`,
   `lib/atmosphere/life-risk.ts`,
   `lib/atmosphere/compute.ts`,
   and `lib/atmosphere/assemble-input.ts`.
   Add `lib/astrology/profections.ts`,
   `lib/astrology/solar-arc.ts`, and
   `lib/atmosphere/temporal-context.ts` only for the candidate temporal
   confluence fields. Use the existing pressure-window `ExplainabilityPacket`
   as a source through an explicit adapter; do not pretend its current domain
   scores are the Life Risk result.

4. **Integrate the four-slot deterministic engine.**
   - Port the nine `lib/atmosphere/today-oracle/` modules listed in
     [`CANDIDATE_DEPENDENCY_CLOSURE.md`](./CANDIDATE_DEPENDENCY_CLOSURE.md).
   - Add the candidate deterministic Core/Mask dependencies:
     `lib/self/dual-layer-lens.ts`, `lib/self/dual-layer-maps.ts`, and, for the
     latest snapshot, `lib/self/type-style.ts`.
   - Adapt the existing `lib/transit-calculator.ts` rows and add/test the
     missing transit normalization helpers required by `facts.ts`.
   - Reuse current `lib/safety/copy-safety.ts`; port the deterministic voice
     pass only if preserving the latest candidate copy behavior.
   - Keep the chain evidence-based. Core/Mask can change personal framing and
     action shape, not event facts, risk scores, or the selected weather.

5. **Wire a small dashboard consumer and add regression coverage.**
   - Add the four slots at a narrow existing dashboard integration point;
     do not port the candidate dashboard wholesale.
   - Add tests for current-source adapters, the complete packet-to-four-slot
     path, explicit client-local date/carryover, and invariant weather under
     Core/Mask changes.
   - Keep the candidate unit scenarios in the closure report as required
     behavior. Add a deterministic API/dashboard test; candidate API tests
     currently exercise optional LLM polish instead.

### Explicitly out of scope

- `personal-ai.ts`, `today-brief-evidence.ts`, `/api/today-brief`,
  `useTodayBriefPolish`, `rationale-ai.ts`, and every LLM prompt/polish path.
  Deterministic facts or slots must never be invented, repaired, or rewritten
  by an LLM.
- `.dropstone` database files, `AtmospherePatternRecord`, pattern-store
  persistence, migrations, journal/history, and other database work.
- Candidate standalone `/api/atmosphere` chart rebuild, premium/auth plumbing,
  unrelated dashboard redesign, future-sight, weekly-character, and analytics.
- Bulk replacement of shared files whose candidate revisions differ. In
  particular, preserve current `types/astrology.ts`, predictive-transit,
  pressure-engine, personality, transit-lookup, and chart-calculation
  behavior behind explicit adapters until each semantic delta is reviewed.

## Risks and required gates

1. **Domain semantics:** A lossy mapping from current nine-domain scores to
   candidate six-domain support/friction would make supportive, challenging,
   mixed, and multi-domain outputs unreliable. Use candidate event-level
   valence inputs and candidate risk scoring, not a rename-only adapter.
2. **Weather/personality separation:** Current pressure scores are MBTI
   modified; candidate scores are not. Verify that the new consumer receives
   persona-neutral scores and that changing Core/Mask changes only the
   interpretation/move, never the packet's sky facts or risk. Preserve
   existing pressure behavior for other consumers unless separately approved.
3. **Date/carryover:** Candidate novelty and risk calculations are date
   sensitive. Missing client-local date can rotate a move or shift a window.
4. **Baseline failures:** Existing 16 test failures and the Stripe-config build
   stop are recorded in [`TEST_AND_VERIFICATION_REPORT.md`](./TEST_AND_VERIFICATION_REPORT.md).
   The 7 MBTI/forecast and 2 MBTI fusion failures are particularly relevant.
   Future validation must report those as baseline failures unless first
   resolved under separate approval; do not count them as regressions from
   this port.
5. **Pattern persistence:** Candidate pattern storage references a Prisma model
   absent from current schema. It is not needed for deterministic four-slot
   behavior and must stay excluded unless separately approved.
6. **Test depth:** Candidate tests cover supportive, challenging, mixed,
   multi-domain, carryover, no-intervention, Mercury–Neptune fog, and
   Core/Mask framing at unit level. There is no deterministic current-source
   API/dashboard integration regression test.

## Recommendation

**B. Selective port is not feasible; a broader deterministic Life Weather
integration is required.** The bounded scope is the deterministic packet
contract/scorer plus explicit adapters from current services and the
four-slot engine. This does **not** require copying the 81-file candidate API
closure, LLM polish, database binaries/schema, or unrelated Life Weather
features. No implementation is authorized by this decision; stop for owner
approval before proceeding.
