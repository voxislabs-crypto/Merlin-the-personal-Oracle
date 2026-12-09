# Phase 2A — Candidate Dependency Closure

**Checked:** 2026-12-09
**Integration branch:** `merlin/personal-oracle-integration`
**Integration baseline:** `origin/clean-main` at `726c2fef18a50a67d2f8fe4b37cda3a94fa5bd64`
**Candidate snapshots:** `origin/today-move-compose` at `e62631f629657395558355a81d7497c337db7040`; `origin/today-brief-type-style` at `bc6bca5bda4862a5967257043ef7c84b5cec12dc`

This is a source and contract investigation only. No application source, database
file, schema, migration, or `clean-main` ref was changed.

## Result in brief

The four-slot engine is not an isolated formatter that can consume the current
pressure response as-is. Its latest candidate import closure has 20 internal
files; `clean-main` has only three of those paths, and only the copy-safety
implementation is directly compatible. More importantly, the engine requires
an `AtmospherePacket` containing a scored `LifeRiskPacket` (domain-level
friction and support, windows, timing, and carryover-relevant facts). The
current pressure engine does not produce that contract.

The current dashboard does have useful raw inputs. The candidate's
`lib/atmosphere/from-dashboard.ts` demonstrates a mapping from pressure-window,
forecast, storms, chart, and calibration data into the candidate scorer. That
is evidence that a new endpoint and a second chart/transit calculation are not
mandatory. It is not evidence that the current pressure/domain scores can
replace the missing Life Weather scoring layer.

The separate candidate `/api/atmosphere` route has an 81-file closure on the
latest branch (79 on `today-move-compose`). It should not be copied wholesale:
the candidate dashboard adapter can reuse existing services, while the route
also brings chart recalculation, optional pattern persistence, optional LLM
rationale, and changed shared modules.

## Candidate snapshots compared

`today-move-compose` is the merge base of `today-brief-type-style`; the latter
adds the Core/Mask type-style pass and LLM brief-polish work. The deterministic
four-slot engine closure grows from 19 to 20 files: the one new core dependency
is `lib/self/type-style.ts`. The atmosphere API closure grows from 79 to 81;
the additional files are `lib/astrology/resonance-weight-math.ts` and
`lib/chart-provenance.ts`.

The latest deterministic output remains one evidence chain:

1. **What** — selected sky/chart facts.
2. **Why me** — relevant domains and Core/Mask context.
3. **How to ride it** — navigation tied to the selected evidence.
4. **Today's move** — a bounded action, including an explicit no-intervention
   option.

The `lib/atmosphere/life-weather-copy.ts` helper is a separate, older
three-beat brief. It is not a substitute for this four-slot contract.

## Four-slot engine: complete 20-file import closure

The ordered list below is a dependency-first traversal of
`lib/atmosphere/today-oracle/index.ts` on `today-brief-type-style`.
“Available, compatible” means the current implementation exports the required
surface without a candidate-only change; it does not mean the whole candidate
subsystem exists.

| Candidate file | `clean-main` classification | Role / compatibility evidence |
| --- | --- | --- |
| `types/astrology.ts` | Available, requires an adapter | Candidate adds optional transit-driver metadata and makes `DomainScore.opportunity` and `DomainScore.tone` required. Current `DomainScore` has neither field. Do not copy the candidate type change blindly. |
| `lib/dashboard/cosmic-rating.ts` | Missing; type-only dependency in this closure | Supplies the candidate `DayRating` alias referenced by `AtmospherePacket`; the four-slot code does not read the field. Can be removed from a deliberately narrowed packet contract. |
| `lib/atmosphere/pattern-types.ts` | Missing; type-only dependency in this closure | Re-exported by candidate `AtmospherePacket` for patterns; the four-slot engine does not read `packet.patterns`. Can be removed if the input contract is narrowed and pattern features are deferred. |
| `lib/atmosphere/types.ts` | Missing and necessary as written | Defines `AtmospherePacket`, `LifeRiskPacket`, domains, and event/input contracts. A narrow local input type could reduce imports, but cannot supply the absent risk calculations. |
| `lib/transit-lookup.ts` | Available, requires an adapter | Current transit rows already contain `transit_aspect`, `orb`, `score`, `adjustedScore`, `do`, and `dont`. Current exports do not include candidate `parseTransitAspectKey`, `formatTransitAspectKey`, `aspectBand`, or `titleCasePlanet`; candidate adds extensive interpretation data too. |
| `lib/atmosphere/today-oracle/types.ts` | Missing and necessary | Defines transit facts, ranked themes, move memory, and the four-slot brief. |
| `lib/atmosphere/today-oracle/facts.ts` | Missing and necessary | Collects facts from lookup rows, Life Risk drivers, and the dominant driver without generating prose. |
| `lib/atmosphere/today-oracle/meaning.ts` | Missing and necessary | Maps facts to deterministic themes and evidence-backed meaning. |
| `lib/datetime/local-calendar.ts` | Missing and necessary for date-safe behavior | Used by novelty/carryover logic. The candidate explicitly avoids silently substituting server UTC for the client's local day. |
| `lib/atmosphere/today-oracle/novelty.ts` | Missing and necessary | Handles same-day stability and yesterday/carryover rotation. |
| `lib/safety/copy-safety.ts` | Available and compatible | Required exports and behavior are present on `clean-main`; the candidate diff is a comment-only clarification. |
| `lib/voice/merlin-voice.ts` | Missing and necessary to reproduce latest synthesis | Deterministic copy pass used by candidate synthesis. It is not the LLM polish layer. |
| `lib/self/dual-layer-lens.ts` | Missing and necessary for candidate personalization | Builds the Core/Mask tension lens used in the personal explanation. |
| `lib/atmosphere/today-oracle/personality-lens.ts` | Missing and necessary | Adapts the self lens to Oracle copy. |
| `lib/self/dual-layer-maps.ts` | Missing and necessary | Provides Core threat, Mask symptom, and dual-layer card mappings used by copy and synthesis. |
| `lib/atmosphere/today-oracle/personal-copy.ts` | Missing and necessary | Builds domain, driver, personal-hook, and constraint copy. |
| `lib/self/type-style.ts` | Missing on `clean-main` and `today-move-compose`; present on latest candidate | Latest candidate shapes action sentences by Core/Mask. Porting only the older snapshot would not reproduce the latest type-style behavior. |
| `lib/atmosphere/today-oracle/headline.ts` | Missing and necessary | Selects polarity/theme and composes the What/Move logic; depends on type-style in the latest snapshot. |
| `lib/atmosphere/today-oracle/synthesis.ts` | Missing and necessary | Assembles the single four-slot chain and applies the deterministic voice pass. |
| `lib/atmosphere/today-oracle/index.ts` | Missing and necessary | Orchestrates facts, themes, carryover, packet evidence, and synthesis. |

The 20-file closure is the exact source import closure, not a claim that every
transitive type is essential to a minimal reimplementation. In particular,
`DayRating` and pattern types can be dropped from a narrowed Oracle input. The
required semantic input cannot: `index.ts` reads packet date, lunar context,
intensity, confluence, and `risk`; `facts.ts` reads risk top drivers and the
dominant driver. The risk packet is not present on `clean-main`.

## Broader candidate API closure

Static import traversal from the candidate `app/api/atmosphere/route.ts`
reaches 81 internal files on `today-brief-type-style`. Compared by Git blob,
not by filename similarity:

### Already available and source-identical: 11

`data/mbti-storm-responses.json`; `lib/aspect-detection.ts`;
`lib/astrology/pressure-engine/archetypes.ts`;
`lib/astrology/pressure-engine/explainability.ts`;
`lib/astrology/pressure-engine/safety.ts`;
`lib/astrology/pressure-engine/temporal-pressure.ts`;
`lib/astrology/pressure-engine/weights.ts`; `lib/mbti-system.ts`;
`lib/resonance-types.ts`; `lib/theme-assignment.ts`; `shared/schema.ts`.

These are source-identical in the two snapshots. Their presence does not imply
that the route's other contracts or runtime requirements are satisfied.

### Available but requiring compatibility review/adapter: 26

`lib/astrology/advanced.ts`; `lib/astrology/calculate.ts`;
`lib/astrology/confluence-detector.ts`; `lib/astrology/ephemeris.ts`;
`lib/astrology/mbtiFusion.ts`; `lib/astrology/predictive-transits.ts`;
`lib/astrology/pressure-engine/domains.ts`;
`lib/astrology/pressure-engine/index.ts`;
`lib/astrology/pressure-engine/personalization.ts`;
`lib/astrology/resonance-weights.ts`; `lib/astrology/storms.ts`;
`lib/astrology/transits.ts`; `lib/engine-fallback.ts`; `lib/engine.ts`;
`lib/mbti-overlay.ts`; `lib/personality/fusion.ts`; `lib/prisma.ts`;
`lib/resonance-database.ts`; `lib/safety/copy-safety.ts`;
`lib/subscription-tier.ts`; `lib/subscription-validation.ts`;
`lib/swiss-ephemeris-core.ts`; `lib/transit-calculator.ts`;
`lib/transit-lookup.ts`; `lib/user-context.ts`; `types/astrology.ts`.

“Requires review/adapter” is deliberately conservative: each file differs from
the candidate blob, and therefore its exported contract must be checked before
reuse. Some differences are substantive. For example, candidate
`predictive-transits.ts` adds a dual-layer lens and mask input, and explicitly
sets its MBTI score modifier to `1`; current `predictive-transits.ts`
multiplies event intensity by an MBTI modifier, and the dashboard passes
`mbtiType` into `/api/pressure-window`. Current `/api/pressure-window` does not
accept a mask. Candidate `transit-lookup.ts` adds the fact parser/band helpers
and new move banks. Candidate domain scoring adds event-to-domain mapping and
opportunity/support fields.

### Missing from `clean-main`: 44

The following paths are in the candidate API route's closure but absent from
`clean-main`. “Necessary” below means necessary to reproduce the candidate
route or scorer as written; several route-only files can be avoided by using
the current dashboard services and a tested adapter.

| Group | Missing files | Classification |
| --- | --- | --- |
| Life Weather packet/scoring | `lib/atmosphere/assemble-input.ts`, `compute.ts`, `confluence.ts`, `global-pressure.ts`, `headline.ts`, `intensity.ts`, `life-risk.ts`, `normalize.ts`, `pattern-tags.ts`, `pattern-types.ts`, `reality-check.ts`, `score-shape.ts`, `temporal-context.ts`, `tone.ts`, `types.ts` | Missing and necessary for the candidate packet/scoring behavior. `pattern-tags`/pattern types can be narrowed if pattern output is explicitly deferred. |
| Optional pattern persistence and LLM rationale | `lib/atmosphere/pattern-personalization.ts`, `pattern-store.server.ts`, `rationale-ai.ts`, `lib/llm-config.ts` | Optional/unrelated to deterministic four-slot reasoning. The pattern store also calls `prisma.atmospherePatternRecord`, which is absent from the current `prisma/schema.prisma`; exclude it without schema/migration approval. Rationale enhancement is LLM-based and must not invent or repair deterministic reasoning. |
| Additional calculations/runtime | `lib/astrology/natal-angles.ts`, `natal-sensitivity.ts`, `pressure-engine/drivers.ts`, `pressure-engine/lay-reason.ts`, `profections.ts`, `resonance-weight-math.ts`, `solar-arc.ts`, `storm-playbook.ts`, `zodiac.ts`, `lib/chart-provenance.ts`, `lib/sweph-runtime.ts` | Necessary only for the standalone candidate API's chart/predictive/temporal/storm construction. Reusing the current pressure-window, forecast, storms, and chart outputs can avoid several of these, but must be proven with adapters. |
| Personality helpers | `lib/personality/chart-source.ts`, `fallback.ts`, `persona-spec.ts`, `profile.ts` | Candidate route/fusion dependencies; not needed if the current chart and Core/Mask hook output are adapted directly. Candidate personality source behavior must not be assumed equivalent. |
| API/runtime support | `app/api/atmosphere/route.ts`, `lib/debug.ts`, `discussion-controller.ts`, `premium-grants.ts`, `prisma-errors.ts` | Route wrapper and its server/runtime plumbing. The current dashboard can be the consumer; no need to copy the candidate route wholesale. |
| Shared support for candidate packet/Oracle | `lib/dashboard/cosmic-rating.ts`, `lib/datetime/local-calendar.ts`, `lib/self/dual-layer-lens.ts`, `lib/self/dual-layer-maps.ts`, `lib/voice/merlin-voice.ts` | Type/date/personalization/copy dependencies needed by candidate behavior; some type fields can be narrowed, but date and dual-layer behavior require explicit treatment. |

The latest closure includes `pattern-store.server.ts` and
`rationale-ai.ts` because the candidate route imports them. Their presence in
the closure is not a reason to include them in a deterministic port.

## Current input and contract comparison

| Candidate requirement | Current source | Finding |
| --- | --- | --- |
| Predictive events with transit, timing, scores, domains/valence, and narrative | `/api/pressure-window` calls `buildPredictiveTransitBundle`; runtime events carry these fields. | Raw data are available. Current `hooks/usePressureWindow.tsx` declares a narrower event shape and omits timing, domains, volatility, and narrative risk/opportunity, so a typed adapter/contract update is required. |
| Weather facts independent of Core/Mask | Current `buildPredictiveTransitBundle` applies `getMbtiModifier` to event intensity; current dashboard calls `calculatePressureWindow` with `mbtiType`. Latest candidate explicitly sets that score modifier to `1` and uses Core/Mask only for its MBTI lens. | The candidate `from-dashboard.ts` mapping does not neutralize current MBTI-weighted events. The four-slot consumer must obtain a persona-neutral pressure result (for example, an isolated call without `mbtiType`, leaving existing consumers/default semantics unchanged) or receive an explicitly approved service option. Reusing the current dashboard packet as-is can change risk/weather when Core changes. |
| `LifeRiskPacket`: friction/support windows, six life domains, domain hit lists, next peaks, confidence, and a scored horizon | Current `ExplainabilityPacket` and `DomainScore` | Not supplied. Current `LifeDomain` has nine different values. `buildDomainScores` copies the same global pressure, volatility, confidence, and drivers to every domain; it does not calculate domain-specific friction/support. It cannot safely stand in for `computeLifeRisk`. |
| One deterministic intensity/confluence/risk packet | Current pressure-window response plus candidate `computeAtmosphere` | Existing pressure-window data can be the input, but the scorer and packet contract are absent. Candidate `from-dashboard.ts` is an explicit adapter example; it calls the missing scorer rather than translating pressure scores directly into a fake risk packet. |
| Transit fact rows | Current `lib/transit-calculator.ts` | Row fields align with `TodayFactTransitRow`; candidate normalization/parser helpers do not exist on current `lib/transit-lookup.ts`. Build/test an adapter or port the helpers, rather than assuming a same-named lookup file is compatible. |
| Local day, lunar phase, and progressed Moon | Current pressure window returns lunar timing/progressed Moon; current hook sends timezone offset but not `clientDate`. | Candidate adds client-local date handling. A date-aware adapter is required to preserve carryover and avoid UTC day rollover. Do not use the candidate risk code's UTC fallback as an implicit local date. |
| Profection/solar-arc temporal context | Current dashboard chart data and pressure window | The chart is available, but current pressure response does not provide these candidate temporal inputs. Candidate `temporal-context.ts` depends on absent profection and solar-arc calculations. |
| Core and Mask | Current personality response exposes `firmware` (Core), `hardware` (Mask), and `dualOverlay`; current MBTI fusion documents those meanings. | The raw distinction exists and can be adapted. Candidate deterministic maps/lens/type-style rules are absent. Preserve weather facts independently of Core/Mask copy; do not port the candidate predictive modifier as if it were the same service. |
| Check-in/reality adjustment | Current dashboard has `useCheckins`; candidate `computeAtmosphere` accepts mood/stress/energy reality-check input. | A value mapping and regression test are still needed. It can be omitted/neutral for an initial packet only if the product explicitly accepts that behavior. |
| Storms and daily forecast | Current `useStorms` and `useForecast` outputs | Candidate `from-dashboard.ts` maps these sources. The data sources exist, but candidate packet fields need explicit mapping and tests. The separate current domain forecast is not a replacement for Life Risk domain scoring. |

## Explicit exclusions

- **LLM polish:** exclude `lib/atmosphere/today-oracle/personal-ai.ts`,
  `lib/atmosphere/today-brief-evidence.ts`, `app/api/today-brief/route.ts`,
  `hooks/useTodayBriefPolish.tsx`, the LLM polish tests, and the optional
  `rationale-ai.ts` call. No model may create, repair, or alter the four
  deterministic evidence slots.
- **Database artifacts and persistence:** exclude `.dropstone` database
  binaries, pattern journaling/storage, and schema/migration work. Current
  Prisma schema has no `AtmospherePatternRecord` model.
- **Unrelated Life Weather features:** exclude journal, future-sight, weekly
  character, analytics, dashboard redesign, overrides, and history/memory
  storage except the small deterministic move-memory contract actually used
  by the four-slot engine.
- **Candidate route replacement:** do not copy the whole candidate API route
  or recalculate an already-available chart/transit bundle without a concrete
  requirement. Prefer adapting current service outputs.

## Candidate test map and gaps

| Scenario / invariant | Candidate coverage |
| --- | --- |
| Supportive day; soft evidence must not become false pressure | `today-oracle.test.ts` “uses a green action…”; `today-headline.test.ts` support-day/green-day cases; `life-risk.test.ts` soft-support case. |
| Challenging day and a concrete, constrained move | `today-oracle.test.ts` actual chart-hit/6pm constraint cases; `today-headline.test.ts` storm and action-block cases; `life-risk.test.ts` hard-pressure case. |
| Mixed signals and confidence separation | `today-oracle.test.ts` “splits chart confidence from interpretive confidence when signals mix.” |
| Multi-domain weather | `today-oracle.test.ts` does not reduce more than two tight domains to relationships; `life-risk.test.ts` scores domain hits. |
| Carryover without repeating yesterday's assignment | `today-oracle.test.ts` and `today-headline.test.ts` carryover and same-day snapshot cases; `novelty.ts` owns rotation. |
| No-intervention | `today-headline.test.ts` “mild releasing weather can conclude nothing new needs to happen.” |
| Mercury–Neptune fog is not a green opening | `today-oracle.test.ts` and `today-headline.test.ts` explicitly reject soft fog as support. |
| Core/Mask changes framing, not the underlying weather | `today-oracle.test.ts` same-sky Core comparisons and separate weather/framing case; latest `today-brief-type-style.test.ts` exercises Core/Mask style. |
| Packet completeness, confluence, and risk scoring | Candidate `compute.test.ts` and `life-risk.test.ts`. |

Candidate unit tests are evidence of intended behavior, not passing tests on
this integration branch: their dependencies are absent here. No deterministic
atmosphere API integration test or current-dashboard-to-four-slot regression
test was found. The latest type-style test also contains an LLM prompt assertion;
that case is outside the deterministic test set. `today-brief-route.test.ts`
tests optional polish, not the deterministic packet API.

Existing branch failures must remain baseline failures, not be attributed to
future integration regressions. See
[`TEST_AND_VERIFICATION_REPORT.md`](./TEST_AND_VERIFICATION_REPORT.md): 3 test
suites failed (16 tests total), including 7 `mbti-forecast-integration` and 2
`mbtiFusion` failures; the build also stops at missing Stripe runtime
configuration. The 9 MBTI/forecast failures overlap relevant input areas and
must be reported separately from any future candidate regression results.
