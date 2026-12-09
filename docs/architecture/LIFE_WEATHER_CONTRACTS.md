# Life Weather Contracts

**Phase:** 2B
**Integration branch:** `merlin/personal-oracle-integration`
**Status:** Stage 2 — deterministic packet computation; source adapters and dashboard integration remain

## Contract boundary

Life Weather is a deterministic calculation layer between the existing
pressure/forecast services and the four-slot Today Oracle. Its input is
structured evidence; its output is a typed score packet. It does not call an
LLM, persist data, or reinterpret a missing value as favorable weather.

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

## Stage 1–2 verification and remaining work

- `tests/atmosphere/life-risk.test.ts`: 9 focused cases pass.
- Stage 2 focused suites (`life-risk`, `compute`, `global-pressure`,
  `reality-check`, and `confluence-v2`): 32 tests pass.
- `npx tsc --noEmit`: passes.
- Targeted ESLint passes with `ESLINT_USE_FLAT_CONFIG=false` for the
  repository's legacy `.eslintrc.json`.
- The packet computation adds no persistence, fetch, server-only imports, or
  LLM dependencies; pass an explicit date for reproducible scoring.
- Confluence scoring supports the candidate's solar-arc and profection source
  types locally. The current shared confluence detector remains unchanged.
- `assembleAtmosphereInput` defines the typed composition boundary, but no
  adapters to the existing pressure-window, forecast, storms, chart, check-in,
  or Core/Mask services have been connected yet. In particular, persona-neutral
  pressure acquisition is still required before this packet can be used by the
  Today Oracle.
- Four-slot composition and narrow dashboard rendering remain later stages.
- Current baseline failures remain those recorded in
  `TEST_AND_VERIFICATION_REPORT.md`; stage results must be reported
  separately from them.
