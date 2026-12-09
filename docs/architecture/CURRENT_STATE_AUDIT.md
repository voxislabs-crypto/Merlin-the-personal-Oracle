# Current State Audit

**Checked:** 2026-12-09
**Audited ref:** `merlin/personal-oracle-integration` at the Phase 0/1 baseline
**Evidence standard:** Code paths and tests were inspected. No configured production
environment or live user flow was available, so code presence is not treated as
proof of end-to-end operation.

## Summary

The current branch is a substantial but older dashboard-oriented application.
Its calculation, forecast, chat, user-context, pressure, feedback, and voice
features are spread across Next.js routes and `lib/` services. The target
Life Weather / four-slot Today Oracle implementation described in the handoff
is not present on this branch. The current daily Oracle is a separate
forecast-and-pattern message, not the four-slot synthesis.

The default branch's history is unrelated to `origin/main` and the two
development refs. The working branch remains based on `clean-main`; no feature
code has been recovered. See [BRANCH_RECOVERY.md](./BRANCH_RECOVERY.md).

## Feature inventory

| System | Status on this branch | Evidence and gap |
| --- | --- | --- |
| Astrology and natal calculations | Implemented; end-to-end unverified | `/api/calculate-birth-chart` calls the engine and fallback. The `useBirthChart` suite currently fails 7 tests; the live calculation flow was not run. |
| Transit calculations | Implemented; partially verified | `/api/transits` uses current and predictive transit services plus resonance weighting. The MBTI forecast integration suite has failures involving expected transit tags and lunar-phase data. |
| Atmosphere / Life Weather | Partially implemented | A pressure engine exists under `lib/astrology/pressure-engine/`, exposed through pressure-window and domain-forecast routes. The separate `lib/atmosphere` packet and atmosphere endpoint used by the target branch are absent. `domain-forecast` repeats the same baseline domain scores for each date rather than calculating a distinct daily series. |
| Today Oracle | Present, but not the target contract | `/api/daily-oracle` combines a forecast summary, user snapshot, and pattern mirror into one message. The dashboard renders `DailyOraclePulse`; the four-slot What / Why me / How / Move contract is absent. Current copy can prescribe generic actions and assert a user's motives. |
| Daily and weekly forecast | Implemented; partially verified | `/api/forecast` and `/api/weekly-forecast` feed forecast hooks/components. The MBTI integration suite has 7 failures, including expected overlay and summary fields. The production build does not reach a complete route-data pass. |
| Future Sight | Missing on this branch | Timeline, life-arc, and progressed-chart routes exist, but no Today / three-day / week Future Sight contract was found. |
| Core / Mask personality | Partially implemented | `/api/personality` and `lib/personality/fusion` produce firmware/hardware and merged MBTI data; dashboard cards display it. Two `mbtiFusion` tests fail. These are astrology-derived interpretations, not validated psychological assessments. |
| Oracle Chat | Implemented; runtime unverified | `/api/oracle-chat` supports xAI or Groq selection and streams responses. `OracleMemory` stores up to 50 messages per user in process memory, not durable storage. The production LLM stream was not tested. |
| User context and memory | Partially implemented | `UserContextSnapshot` stores a small mutable snapshot; `UserInteractionEvent` stores typed event records and JSON metadata. Chat history is process-local. There is no unified, provenance-bearing memory model for stable facts, temporary context, inferences, and outcomes. |
| Resonance and calibration | Implemented but disconnected across feedback paths | Resonance feedback updates personal, cluster, and global records; calibration recomputes bounded weights from resonance feedback logs. Daily Oracle `hit/missed` feedback writes interaction events instead, and check-ins are also interaction events; these do not enter the calibration query. Calibration and history route tests pass. |
| Journal and check-ins | Check-ins implemented; journal absent | Authenticated check-in routes store readings in `UserInteractionEvent.metadataJson`; history is covered by passing route tests. No journal-specific endpoint, model, or UI flow was found. |
| Synastry / Bonds | Implemented; end-to-end unverified | Dashboard relationship flow calculates a second chart and posts both charts to `/api/synastry`. The route expects both charts to contain `positions`; no synastry integration test was found. |
| Numerology | Missing | No numerology route, service, UI flow, or data model was found on this branch. |
| Prophecy | Implemented; route-tested | `/api/prophecy` generates deterministic text and optionally requests Groq polishing; history uses interaction-event metadata. Prophecy and history tests pass. Live provider and persistence behavior were not tested. |
| Life Arc / timeline | Implemented; unverified | Life-arc, timeline, and progressed-chart routes and dashboard components exist. No end-to-end test was found. |
| Authentication and subscriptions | Partially implemented; runtime unverified | Clerk is used in selected routes and tier gates are present. Some user-specific routes accept a body `userId` without a visible Clerk ownership check. Stripe is present, but `npm run build` fails while loading the webhook because no Stripe API key/authenticator is configured. |
| Voice and speech | TTS implemented; speech recognition missing | `/api/tts` calls ElevenLabs or PlayHT and uses a filesystem cache; audio components call the route. No speech-recognition implementation was found. Provider calls were not tested. |

## Cross-cutting findings

- **Branch mismatch:** the target four-slot implementation depends on an
  atmosphere packet and service tree absent here. Porting only its brief/API
  files would leave unresolved contracts. Do not recover it as an isolated
  feature.
- **Repeated calculations:** forecast, transits, pressure, and domain routes
  independently calculate or rebuild related chart/transit data. Define a
  shared, typed request context before integrating another layer.
- **Time-series meaning:** domain forecast currently maps one computed domain
  baseline onto every requested date. It should not be described as a
  date-specific forecast without changing and testing that behavior.
- **Feedback semantics:** “hit/missed”, resonance feedback, check-ins, and
  historical outcomes have different meanings and storage paths. User
  satisfaction is not measured predictive accuracy.
- **Identity and authorization:** authentication is inconsistent across
  user-specific routes. Audit each route's identity source and ownership check
  before unifying memory or feedback.
- **Provider configuration:** Oracle Chat has an xAI/Groq switch, while other
  services use provider-specific paths. Provider selection is not a single
  application-wide abstraction.
- **Safety:** parts of the chat prompt contain physical-health and injury
  associations derived from astrology, and pattern copy can be confrontational.
  Review these before exposing health-related or inferred personal guidance.
- **Persistence:** Prisma uses SQLite and the tracked Prisma tree contains only
  the schema, not migration history. No schema migration was attempted.
- **Runtime verification:** baseline tests, type-check, Prisma validation, lint,
  and build results are recorded in
  [TEST_AND_VERIFICATION_REPORT.md](./TEST_AND_VERIFICATION_REPORT.md).

## Evidence limits

This audit is a static path trace plus the documented local test run. It does
not verify production environment variables, Clerk identity, Stripe webhooks,
external model providers, TTS providers, database durability in deployment, or
user-visible behavior in a running browser.
