# Feature Dependency Map

**Checked:** 2026-12-09
**Scope:** Current `clean-main`-based integration branch

This map describes the existing paths found in code. Runtime completion is not
inferred from a route or component existing.

## Main data flow

```text
Birth intake / dashboard
  -> /api/calculate-birth-chart
  -> lib/engine.ts (Swiss Ephemeris) with lib/engine-fallback.ts fallback
  -> BirthChartData
       -> /api/forecast -> ephemeris forecast + transit-calculator enrichment
       -> /api/transits -> current/predictive transits + resonance weighting
       -> /api/interpret -> interpretation + transit windows + context + optional Grok
       -> /api/personality -> Core/Mask MBTI derivation
       -> /api/pressure-window and /api/domain-forecast -> predictive bundle + pressure engine
       -> /api/daily-oracle -> forecast + user snapshot + pattern mirror + tone layer
       -> /api/oracle-chat -> chart/transit/forecast/context prompt -> xAI or Groq stream
       -> /api/synastry <- second chart calculated by the dashboard

User-specific state
  -> Prisma SQLite
       -> UserContextSnapshot
       -> UserInteractionEvent
       -> ResonanceUser / PersonalResonanceRecord
          / GlobalResonanceRecord / ClusterResonanceRecord
          / ResonanceFeedbackRecord
  -> hooks/components display check-ins, feedback, calibration history, patterns
```

## Feature paths

| Feature | Frontend entry | API / service path | Persistence or provider | Current verification |
| --- | --- | --- | --- | --- |
| Natal chart | `app/astro-calculator`, dashboard `BirthChart` | `/api/calculate-birth-chart` -> `lib/engine.ts` / fallback | Browser dashboard also restores chart data from local storage | Hook suite fails; no browser flow verified |
| Interpretations | Dashboard `ChartInterpretation`, `useInterpretations` | `/api/interpret` -> `InterpretationEngine`, transit bundle/windows, user context, optional `lib/grok-service.ts` | xAI in Grok service; no interpretation persistence established | Component explainability test passes; runtime unverified |
| Current transits | `ActiveTransits`, `useTransits` | `/api/transits` -> `lib/astrology/transits.ts`, predictive bundle, resonance weights | Prisma resonance records may weight events | No end-to-end verification |
| Daily forecast | `DailyForecast`, `useForecast` | `/api/forecast` -> `getTodaysForecast` plus `generateDailyForecast` | No forecast-result persistence found | Forecast integration tests fail on expected enrichment |
| Weekly forecast | `WeeklyCalendar`, `useWeeklyForecast` | `/api/weekly-forecast` -> `getWeeklyWhispers` | No persistence found | No end-to-end verification |
| Pressure / domain weather | `StormsAndNavigations`, pressure/domain hooks | `/api/pressure-window`, `/api/domain-forecast`, `/api/storms` -> predictive transits, pressure engine, resonance weights | User-specific weights from Prisma | Static routes exist; domain series reuses one baseline per day |
| Daily Oracle | `DailyOraclePulse`, dashboard state | `/api/daily-oracle` -> forecast, `getUserContextSnapshot`, `getPatternMirror`, `applyMerlinTone` | Generated message logged as `UserInteractionEvent`; tone layer uses xAI | No four-slot output; no route test |
| Oracle Chat | `OracleChat` / `CollapsibleChatPanel` and stream hook/client | `/api/oracle-chat` -> transits, forecast, storms, MBTI, user context, identity, progression, pattern mirror, `oracle-service` | xAI or Groq selected in route; conversation history in process-local `OracleMemory` | No provider/runtime test |
| User context | Dashboard, context card | `/api/user-context`, `/api/identity-pack` -> `lib/user-context.ts` / `lib/identity-pack.ts` | `UserContextSnapshot` | User-context API uses Clerk; identity-pack route does not visibly authenticate |
| Pattern mirror | Dashboard `PatternMirrorPanel` | `/api/pattern-tracker`, `/api/oracle-feedback` -> `lib/pattern-mirror.ts` | `UserInteractionEvent` | No end-to-end verification; feedback route has no visible Clerk check |
| Check-ins | Dashboard check-in hook | `/api/checkin`, `/api/checkin/history` | `UserInteractionEvent` with JSON metadata | Both route tests pass |
| Resonance feedback | `FeedbackCollector`, thumbs feedback | `/api/resonance-feedback` -> `resonanceDB.processFeedback` | Resonance feedback, weights, and context snapshot in Prisma | No end-to-end verification; route has no visible Clerk check |
| Calibration | Dashboard history/recompute controls | `/api/calibration/recompute`, `/api/calibration/history` -> `recomputeCalibrationProfile` | Reads resonance feedback; stores recompute snapshots as interaction events | Both route tests pass |
| Synastry | Dashboard relationship form | Calculate partner chart, then `/api/synastry` -> `generateSynastryReport` | No persistence found | No end-to-end verification |
| Prophecy | Dashboard `useProphecy` | `/api/prophecy`, `/api/prophecy-history` -> `generateProphecy`, optional Groq polish | Saved history is interaction-event metadata | Prophecy route/history tests pass |
| Life Arc / timeline | Dashboard and timeline pages/hooks | `/api/life-arc`, `/api/timeline`, `/api/progressed-chart` -> timeline/progression engines | No durable result model found | No end-to-end verification |
| TTS | Audio and read-aloud components | `/api/tts` -> `lib/soul/tts.ts` | ElevenLabs/PlayHT; local filesystem cache | Provider/runtime unverified |
| Auth / billing | Clerk sign-in/up, pricing, checkout pages | Clerk plus Stripe checkout/webhook routes and tier validation | Clerk metadata and Stripe | Build fails at webhook module initialization without Stripe configuration |

## Important disconnections and duplicate sources

1. `DailyOraclePulse` feedback posts to `/api/oracle-feedback`, which logs
   `UserInteractionEvent` data. Calibration instead reads
   `ResonanceFeedbackRecord`; these are separate streams.
2. Check-ins are also stored in `UserInteractionEvent`, but the calibration
   recompute path does not correlate check-in readings with forecast windows.
3. Resonance feedback updates resonance records; calibration later deletes and
   recreates a user's personal resonance records from its own aggregation.
4. `oracleMemory` is process-local, while user context and interaction records
   are in Prisma. Chat history therefore does not share the durability of the
   other user context.
5. Forecast, pressure, and domain routes rebuild overlapping chart/transit
   context. The domain route currently repeats a single domain score across
   days, rather than producing distinct daily calculations.
6. User identity comes from Clerk in some routes, but other user-specific
   routes accept a request-body `userId`. Resolve one authenticated identity
   contract before adding shared memory.
7. There is no current-branch API or storage path for journal entries,
   numerology, explicit Future Sight horizons, or speech recognition.
