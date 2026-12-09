# Life Weather Contracts

**Phase:** 2B
**Integration branch:** `merlin/personal-oracle-integration`
**Status:** Stage 4 — deterministic four-slot composer and additive dashboard integration

## Contract boundary

Life Weather is a deterministic calculation layer between the existing
pressure/forecast services and the four-slot Today Oracle. Its input is
structured evidence; its output is a typed score packet. It does not call an
LLM, persist score packets, or reinterpret a missing value as favorable
weather. Only the optional move-continuity value is stored in browser-local
storage.

The current definitions are in `lib/atmosphere/types.ts` and the scorer is
`lib/atmosphere/life-risk.ts`.

### Input

`ComputeLifeRiskInput` accepts:

- An explicit calendar `date` and `windowDays`.
- Existing atmosphere `intensity` and `confidence`, when available.
- Forecast day rating.
- Predictive events with transit names/aspect, scores, timing, domain impacts,
  domain valence, and deterministic narrative fields.
- Optional storm facts and optional confluence evidence.

An event domain is one of `self`, `love`, `career`, `money`, `family`, or
`health`. `impact` is a bounded magnitude; `valence` distinguishes friction
from support. These event-level fields are not interchangeable with the
current nine-value `LifeDomain` / `DomainScore` contract.

### Output

`LifeRiskPacket` separates:

- `overallFriction` and a graduated `calm | watch | friction | storm` level;
- friction, support, and mixed windows with source, timing, confidence, and
  affected domains;
- domain scores with independent `friction` and `support`, hit counts, and
  evidence-linked hits;
- a horizon whose `scored` flag distinguishes “not calculated” from “quiet”;
- top drivers, next friction/support peaks, and provenance.

Friction and symbolic intensity are distinct heuristics, not probabilities.
Soft aspects contribute to support/ease and must not automatically raise
friction. A missing event or unscored day is not evidence of a good day.
`computeLifeRisk` is pure for the same supplied inputs; callers must pass an
explicit valid local calendar date because its fallback date is UTC-based.
`generatedAt` is observational metadata and is expected to change between
calls.

### Full packet consumed by the Oracle

The candidate `AtmospherePacket` combines `LifeRiskPacket` with date, symbolic
intensity, confidence, dominant driver, temporal/lunar context, and confluence.
The Oracle must receive the same packet for a given sky regardless of Core or
Mask. Personality is applied only in the later explanation/navigation layer.

## Existing-service adapter rules

1. Keep current endpoint defaults and semantics for existing consumers.
2. Obtain persona-neutral predictive scores for the Today Oracle. Current
   pressure calculation applies an MBTI score modifier when `mbtiType` is
   supplied; the new adapter must not pass those modified scores through as
   neutral weather.
3. Use current event-level domain impact/valence and timing where present.
   Adapt their static TypeScript response declaration to the actual route
   response rather than substituting current aggregate `DomainScore`s.
4. Map current forecast and storm facts explicitly. Exclude storm
   `navigation`, `personalityReaction`, and randomized description copy from
   deterministic risk inputs.
5. Pass an explicit client-local `date`. Keep Core (`firmware`) and Mask
   (`hardware`) as separate copy inputs; do not feed either into risk scoring.
6. Check-ins are optional reality evidence, not an astrology event. If no
   same-day check-in is available, represent that as absent/neutral rather
   than fabricating a value.
7. Pattern types are currently in-memory contracts only. Do not add pattern
   persistence or a Prisma model as part of this integration.

## Stage 3 adapter behavior and source limitations

- The pressure-window route accepts an additive `personaNeutral: true` option.
  That path omits MBTI and user identity from predictive scoring, skips
  resonance weighting, and marks its response. The existing default request
  still uses its existing MBTI and resonance behavior.
- `adaptAtmosphereSources` refuses pressure-window data without that marker and
  explicitly copies only transit scores, timing, domain impacts/valence, and
  deterministic narrative fields. MBTI lenses, scoring explanations, and
  calibration provenance do not enter Life Weather.
- Current transit rows, chart data, and Core/Mask are kept as separate Oracle
  context; the current transit adapter drops descriptive copy. Firmware maps
  to Core and hardware maps to Mask. None are passed into weather scoring.
- Forecast summary/highlights and lunar labels are used only when the forecast
  date matches the requested client-local date. Its `day_rating` is excluded:
  the route enriches that field using a separate server-current-date call, and
  the transit calculator can fall back to randomized mock transits.
- Storms contribute only dated transit/intensity/domain facts. Randomized
  descriptions, navigation, and personality reactions are excluded.
- Check-ins contribute only valid, same-client-local-day scales. The known
  dashboard streak entry (`Auto check-in from dashboard streak refresh.`) is
  synthetic and is excluded; absent real input stays absent.

## Stage 4 deterministic Oracle

`lib/atmosphere/today-oracle/compose.ts` composes the packet and adapted source
context into four ordered slots: **What → Why me → How to ride it → Today's
move**. The composer uses only current transit facts, date-active neutral
predictive events, same-day dated storm facts, the Life Risk packet, and
separately supplied chart/Core/Mask context. It contains no LLM call,
generated-copy repair, or database access.

- Evidence is normalized to transit keys, matched to current packet windows and
  scored domains, and ranked deterministically. Soft/hard aspects and explicit
  domain valence provide conservative fallbacks when a packet has no matching
  window.
- Supportive, challenging, and mixed signals remain distinguishable. The
  composer considers multiple evidence items and domains; a missing or weak
  fact produces an explicit unscored/no-intervention result rather than a
  favorable-weather claim.
- Core and Mask can shape only the personal explanation and action phrasing.
  The same-sky regression test verifies the Life Risk scores and evidence stay
  identical when those profiles differ.
- Carryover is browser-local and user-scoped. A prior move is continued only
  when its same transit fact is still present in the current evidence and its
  theme remains close to the leading theme; an ended or absent fact cannot
  carry over merely because the calendar day changed.
- The dashboard adds a separate deterministic card beneath the existing Daily
  Oracle Pulse. It uses chart-bound source snapshots to prevent stale data from
  a prior chart from entering the composer. Missing persona-neutral pressure
  is surfaced as an error instead of being presented as a completed reading.
- Theme/action mappings are a bounded rule table, not a complete astrology
  interpretation system. Unmapped points use a general theme; the heuristic
  scores are not probabilities, and no LLM repairs unsupported mappings.

## Stage 1–4 verification and remaining work

- `tests/atmosphere/life-risk.test.ts`: 9 focused cases pass.
- `tests/atmosphere`: 47 focused tests pass, including Oracle regressions for
  supportive, challenging, mixed, multi-domain, dated storm facts, carryover,
  no-intervention, weak evidence, unmapped points, and same-sky/different-Core/Mask.
- `npx tsc --noEmit --incremental false`: passes.
- Targeted ESLint passes with `ESLINT_USE_FLAT_CONFIG=false` for the changed
  source and test files using the repository's legacy `.eslintrc.json`.
- The packet computation and adapters add no persistence, fetch, server-only
  imports, or LLM dependencies; pass an explicit date for reproducible scoring.
- Move continuity uses the existing browser local-storage mechanism only; no
  database, schema, migration, or new server persistence was added.
- Confluence scoring supports the candidate's solar-arc and profection source
  types locally. The current shared confluence detector remains unchanged.
- Current baseline failures remain those recorded in
  `TEST_AND_VERIFICATION_REPORT.md`; stage results must be reported
  separately from them.
- Deployment, merge, database changes, and scope expansion remain unperformed.
