# Merlin Master Architecture Roadmap

**Status:** Working architectural plan; implementation remains gated by focused design reviews and tests.  
**Repository:** X:\Merlin  
**Current workstream:** Natal chart evidence integrity and evidence-backed synthesis  
**Last roadmap consolidation:** 2026-12-10  
**UI invariant:** Preserve the existing primary Weather / Forecast / You navigation. This document does not authorize a dashboard redesign.

---

## 1. Vision

Merlin is intended to become a personal symbolic and predictive intelligence system: it should combine deterministic astronomical calculations, structured symbolic interpretation, personal context, model-based hypothesis generation, temporal reasoning, and outcome evaluation into a coherent Oracle experience.

The system should investigate whether these components, working together, can identify useful patterns and produce better-calibrated forecasts than any one component alone.

This is an engineering and research objective, not an assertion that astrology is scientifically validated, that an LLM is conscious, or that future events can be known with certainty. Merlin must distinguish:
- calculated astronomical facts;
- symbolic interpretations and hypotheses;
- empirically supported predictive relationships;
- user-reported experiences and outcomes;
- model-generated language and speculation.

The product may use evocative Oracle language. It must not misrepresent a symbolic hypothesis as an established fact or a forecast as a certainty.

## 2. Architectural principles

1. **Evidence before interpretation.** Calculations and source facts are produced and validated before a model interprets them.
2. **Deterministic where determinism is appropriate.** Ephemeris calculations, chart geometry, aspect topology, time windows, schemas, evidence validation, scoring rules, and evaluation metrics must be reproducible.
3. **Probabilistic where uncertainty is inherent.** Hypothesis generation and forecasting must expose uncertainty, alternatives, time horizons, and calibration.
4. **Traceability.** Every substantive interpretive or predictive claim should reference its inputs, model/provider, prompt or policy version, and applicable evidence.
5. **Separation of symbolic and empirical claims.** Astrological symbolism can generate hypotheses; it does not independently establish that an event is likely. Empirical predictive value must be measured against baselines.
6. **Provider independence.** No core contract should depend on Groq, Ollama, a particular model family, or one vendor's response format.
7. **Memory is not truth.** Stable user facts, temporary circumstances, user interpretations, model inferences, and observed outcomes must remain distinct, sourced, timestamped, correctable, and subject to expiry.
8. **No silent confidence inflation.** Missing birth time, uncertain location, fallback calculations, incomplete chart evidence, weak model support, or insufficient outcome data must lower confidence or suppress a claim.
9. **Additive integration.** Preserve existing API and UI contracts where possible; introduce new consumers behind explicit adapters and tests.
10. **Human-readable auditability.** Keep enough provenance and evaluation history to explain why Merlin said something and whether it was useful or accurate.

## 3. Target six-system architecture

The six systems are logical boundaries. They do not require six deployments, six agents, or six independent databases.

### System A — Reality and evidence

Responsibilities:
- Swiss Ephemeris and other approved deterministic astronomical calculations;
- natal chart, angles, houses, aspects, configurations, midpoints, fixed stars, and calculated points;
- current and predictive transits, date/time windows, and astronomical context;
- birth-data and calculation provenance;
- source validation, evidence coverage, reliability, and uncertainty;
- external real-world observations only when a feature explicitly needs them.

Primary artifacts:
- BirthChartData and existing chart calculation contracts;
- versioned ChartEvidencePacket;
- transit and temporal evidence packets;
- explicit provenance and calculation-quality metadata.

Rules:
- Never let an LLM invent or repair a calculated placement, aspect, house, timestamp, or source reference.
- Preserve the distinction between missing, rejected, unavailable, fallback-derived, and validated data.
- House-system inference must disclose uncertainty; geometric inference must not be represented as known user-selected metadata.
- Do not interpret a fallback/mock chart as equivalent to a verified ephemeris result.

### System B — Symbolic interpretation and synthesis

Responsibilities:
- combine chart placements, aspects, configurations, dignities, and other evidence into themes;
- rank themes using transparent, versioned salience rules;
- represent reinforcing evidence, tensions, contradictions, and alternative readings;
- connect natal patterns to transit activations without conflating natal identity and current timing;
- produce structured interpretive claims before prose rendering.

Proposed contracts:
- ChartInterpretationSynthesis;
- NatalTheme;
- InterpretiveClaim;
- EvidenceReference;
- ThemeRelationship (reinforces, tensions, qualifies, contradicts, activates);
- SynthesisProvenance.

Each claim should carry:
- claim type and text/semantic payload;
- supporting and qualifying evidence references;
- symbolic interpretation basis;
- confidence or evidence-strength semantics that are not mislabeled as event probability;
- competing explanations where meaningful;
- synthesis/ruleset version.

Do not equate symbolic coherence with psychological diagnosis or empirical predictive accuracy.

### System C — Predictive reasoning and hypothesis evaluation

Responsibilities:
- generate candidate hypotheses from structured evidence and context;
- reason over time horizons and event windows;
- identify alternative explanations and counterevidence;
- produce calibrated probabilities only when a measurable target and evaluation basis exist;
- compare symbolic-feature models with non-astrological baselines;
- track predictions prospectively and evaluate outcomes.

A prediction record should include:
- a clearly defined outcome/event class;
- subject/context scope and forecast horizon;
- issue time and expiry;
- probability or an explicitly non-probabilistic confidence label;
- baseline probability and model version when available;
- supporting/contradicting evidence;
- symbolic feature contribution, if any;
- provider/model identifier and inference settings;
- outcome adjudication status and source;
- scoring metric and evaluation cohort.

Evaluation:
- Use prospective, timestamped predictions rather than retrospective narrative matching.
- Predefine event classes, time windows, outcome criteria, and missing-outcome handling.
- Compare against base-rate, context-only, and context-plus-symbolic-feature baselines.
- Use proper scoring rules (for example, Brier score or log loss) when probabilities are emitted, plus calibration curves and discrimination metrics where sample size permits.
- Separate user resonance/usefulness from forecast accuracy.
- Do not claim a predictive advantage until the evidence supports it.

### System D — Personal context and adaptive memory

Responsibilities:
- maintain relevant personal context and user corrections;
- distinguish stable facts, temporary circumstances, preferences, goals, user-reported experiences, inferred patterns, and independently observed outcomes;
- retrieve context relevant to a specific interpretation or forecast;
- track provenance, timestamps, confidence, correction, retention, and expiry;
- preserve user control and route-level authorization.

Do not add a second memory store by default. First map the existing Prisma models and route identity/ownership contracts. Reuse or extend current persistence only after an explicit data-model review.

No model inference may silently become a durable user fact. User-reported events must not automatically become verified external facts.

### System E — Oracle orchestration

Responsibilities:
- select relevant evidence and context for a task;
- invoke deterministic services and model providers through explicit interfaces;
- coordinate symbolic synthesis, predictive hypotheses, counter-hypotheses, and uncertainty checks;
- enforce evidence references and response schemas;
- decide when to abstain, ask for missing information, or return a no-intervention result;
- produce a unified Oracle response for different Merlin experiences.

The orchestrator is the integration point, not a monolithic prompt and not a requirement to deploy a multi-agent swarm. Start with a testable deterministic workflow and add specialized model roles only when evaluation shows value.

### System F — Experience, calibration, and governance

Responsibilities:
- preserve Weather / Forecast / You as the primary dashboard navigation;
- deliver Today Oracle, natal interpretation, Oracle chat, Soul Reading, and future experiences through shared contracts;
- provide technical evidence detail when useful without overwhelming ordinary product copy;
- collect semantically distinct feedback;
- evaluate usefulness, resonance, calculation correctness, and predictive outcomes separately;
- apply public-facing safety, privacy, transparency, and content policies.

The public presentation may be poetic and concise. It must not claim certainty, scientific validation, or capabilities that internal evaluation has not established.

---

## 4. Shared data flow

    Birth data / current time / user context / optional real-world observations
                             |
                             v
                 A. Reality and evidence
            calculations, provenance, validation
                             |
                  +----------+----------+
                  |                     |
                  v                     v
         B. Symbolic synthesis    Temporal evidence
         themes, tensions,        transits, windows,
         evidence references      context and timing
                  |                     |
                  +----------+----------+
                             |
                             v
                C. Predictive reasoning
            hypotheses, alternatives, forecasts
                             |
                             v
                  D. Personal context
            relevant facts, history, corrections
                             |
                             v
                   E. Oracle orchestration
           evidence selection, model routing, checks,
              abstention, response contract
                             |
                             v
            F. Experience and governance
           Weather / Forecast / You / Oracle surfaces
                             |
                             v
               feedback and outcome evaluation
                             |
                             +----> calibration and
                                    research datasets

This is a conceptual flow, not a requirement that every request invoke every system. Each consumer should request only the capabilities it needs.

## 5. Model and provider strategy

### 5.1 Decision: provider-agnostic model gateway

Do not select one LLM as Merlin's permanent intelligence. Define a provider-neutral model gateway with capability-aware routing.

Proposed interface concepts:
- ModelProvider: provider identity and lifecycle;
- ModelDescriptor: model ID, version/snapshot, license, context limit, supported modalities, structured-output support, tool use, reasoning controls, and local/remote status;
- ModelTask: task type, input contract, output schema, latency/cost/privacy requirements;
- ModelInvocation: provider/model, prompt version, decoding parameters, token usage, latency, and request trace;
- ModelResult: validated output, refusal/abstention, usage, and provenance;
- ModelEvaluation: task-specific benchmark results.

Do not expose provider-specific SDK response objects to domain logic. Normalize them at the adapter boundary.

### 5.2 Hosted inference: Groq is a candidate provider, not a model

Groq provides hosted inference for multiple model families. Its current documentation lists models including GPT-OSS 20B/120B, Qwen 3.8 27B, Llama 3.3 70B, and others. Tool use and structured-output capabilities vary by model; strict JSON-schema output is available only on a documented subset. Recheck the live catalog before selecting production models.

Potential uses:
- low-latency hypothesis generation;
- structured extraction and synthesis;
- alternative-hypothesis generation;
- model comparison and evaluation.

Constraints:
- hosted inference sends prompt content to an external provider; classify and minimize personal data before sending;
- model availability, price, limits, and capabilities change;
- a fast hosted model is not automatically a better reasoning model;
- maintain a local or alternate-provider fallback where practical.

### 5.3 Local/offline inference: candidate research models

A local model can improve privacy, offline availability, experimentation, and control over versioning. It also adds hardware, memory, quantization, packaging, update, and evaluation costs.

Candidate research leads found during the 2026-12-10 review:

- iamaigeek/jyotish-gemma4-12b-v6-lora: a Vedic/Jyotish LoRA adapter for Gemma 4 12B, intended to sit after software chart calculation and retrieval of classical rule records. The model card labels it a research release and says it does not yet meet its own production bar. It is a promising evaluation candidate, not an approved production dependency.
- tidelganesh/gpt2-astro-finetuned: a small GPT-2 horoscope-style fine-tune on approximately 22K examples. Its own model card says it is not conditioned on a specific sign/date/category and is intended for educational/experimental use. Not suitable as Merlin's reasoning core.
- Gtscoob86/astrology-sft-Q8_0-GGUF: a community 7B astrology fine-tune distributed as GGUF. Treat its training data, benchmark claims, provenance, maintenance, and license as unverified until independently reviewed.
- edbuildingstuff/unhinged-horoscopes: a small, narrow horoscope-style model. It is a style experiment, not a chart reasoning engine.

No astrology-specific model should be trusted to calculate charts or supply authoritative facts. The deterministic evidence layer and retrieval corpus remain the source of chart truth.

### 5.4 Preferred model topology — owner direction, integration deferred

**Working architectural decision:** use a two-model topology when the foundation is ready:
1. **Primary general reasoning model:** handles cross-domain reasoning, evidence synthesis, competing hypotheses, temporal reasoning, and structured interpretation.
2. **Specialized offline astrology model:** provides a second, domain-specific interpretive perspective grounded in the same validated evidence and curated source material.

A deterministic symbolic engine and validator remain authoritative for calculated facts, evidence references, schema constraints, and provenance. Neither model may alter chart calculations or silently promote its interpretation into verified fact.

The specialized offline model is a niche reasoning/interpretation component, not the chart calculator and not the sole Oracle intelligence. The two model outputs should be compared or reconciled through explicit orchestration; disagreement should remain visible where it is meaningful rather than being hidden by an automatic consensus step.

**Provider preference:** Groq is a candidate hosted inference route for the primary reasoning role, subject to current model capability, privacy, cost, and benchmark review. Groq is an inference provider, not the model itself. The offline astrology specialist should be selected independently based on its actual model architecture, license, data provenance, hardware requirements, and benchmark performance.

**Sequencing decision:** lock this topology as the target direction, but defer model/SDK integration until the two foundation gates are complete:
- Phase 2.1: evidence integrity, provenance, and validation are independently verified.
- Phase 2.2: deterministic natal synthesis and its evidence-linked contracts are implemented and tested.

Before those gates, it is acceptable to define a provider-neutral interface and model task contracts, but do not couple the evidence or synthesis layers to Groq, a particular model, or an inference SDK.

The two-model topology is a preferred design, not a claim that two models are inherently better. Benchmark it against a single-model baseline. Keep a critic/evaluator and deterministic validator as orchestration capabilities; they do not necessarily require additional model deployments. Multi-model complexity must demonstrate measurable benefit.

### 5.5 Model selection gate

Before adopting a model, evaluate:
- license and commercial redistribution rights;
- model-card quality, training data provenance, and maintenance;
- factual knowledge of the selected astrological tradition;
- ability to interpret supplied chart facts without changing them;
- evidence citation fidelity;
- contradiction handling and abstention;
- structured-output reliability;
- reasoning quality on held-out cases;
- latency, cost, VRAM/RAM, and deployment complexity;
- privacy and data-retention terms;
- stability across model versions.

Use a fixed benchmark of charts and questions, including adversarial and incomplete-data cases. Compare a general model, a domain fine-tune, and a retrieval-augmented general model. Do not infer model quality from fluent horoscope prose.

### 5.6 Retrieval and domain knowledge

Prefer a curated, versioned astrology knowledge base with source attribution over relying solely on a fine-tuned model's latent memory.

Represent each source/rule with:
- tradition and school (for example, Western tropical, Hellenistic, modern psychological, or Jyotish);
- source work, author/translator, edition, and passage locator;
- rule/interpretation and applicability conditions;
- conflicts or alternative traditions;
- provenance, rights/license, and curation status.

Do not blend incompatible astrological traditions without explicitly labeling the source framework. A domain fine-tune can learn vocabulary and interpretive conventions; retrieval provides inspectable source grounding.

---

## 6. Workstreams and phased execution

The master architecture is broader than the current implementation sequence. Execute in dependency order; do not attempt all systems at once.

### Workstream 0 — Baseline and architecture control

- Preserve the current local branch and clean working tree checkpoints.
- Reconcile older documentation against the actual checked-out branch and current source.
- Mark every capability as implemented, partially implemented, unverified, or proposed.
- Keep the original recovery roadmap and its dated audit as historical records.
- Do not merge unrelated Git histories or import whole candidate branches without dependency review.

**Exit gate:** current branch, commits, tests, runtime status, and active architecture contracts are recorded accurately.

### Workstream 1 — Natal evidence integrity (current)

- Maintain the versioned ChartEvidencePacket.
- Validate placements, angles, aspects, configurations, midpoints, fixed stars, karmic indicators, and chart geometry.
- Verify topology validators against actual configuration detectors.
- Review calculation provenance, fallback behavior, birth-time/location completeness, and house-system certainty.
- Ensure evidence extraction has explicit consumers and tests.

**Exit gate:** focused tests demonstrate correct acceptance/rejection and traceable coverage; no unsupported chart facts enter synthesis.

### Workstream 2 — Evidence-backed natal synthesis (next)

- Define ChartInterpretationSynthesis, NatalTheme, claim/evidence references, contradictions, and provenance.
- Build a deterministic synthesis layer before adding generative prose.
- Rank themes through transparent and versioned salience rules.
- Preserve multiple readings and qualifying evidence.
- Distinguish symbolic strength from psychological certainty and event probability.
- Add fixtures for materially different charts and test that outputs differ for evidence-based reasons.

**Exit gate:** every theme and claim traces to validated evidence; conflicting evidence is retained; weak or incomplete evidence produces qualified output.

#### Explicit chart-factor and return-reading expansion

This expansion belongs inside the existing evidence/synthesis work. It does not create a competing architecture or change the primary navigation.

**South Node and Chiron — natal factors**
- Audit the calculation engine and chart-data adapters to confirm both points are actually calculated, named consistently, and carried into `ChartEvidencePacket` as validated `calculated-point` records. Current evidence coverage checks for `North Node`, `South Node`, and `Chiron`; coverage presence alone does not prove the upstream calculator supplies them for every chart.
- Add explicit symbolic factor definitions and synthesis claims for South Node and Chiron, including sign and house only when validated.
- Preserve validated aspects and source references. Do not duplicate them as ordinary planetary placements or infer missing houses.
- Test presence, absence, alias normalization, provenance failure, and chart-to-chart variation. Missing points must produce a coverage limitation, not a fabricated placement.

**Solar Return and Lunar Return — time-specific charts**
- Existing modules are present: `lib/astrology/solar-return.ts`, `lib/astrology/lunar-return.ts`, `lib/astrology/returns-utils.ts`, `lib/astrology/returns-ephemeris.server.ts`, and `lib/astrology/returns-types.ts`. Treat these as partially implemented capabilities, not features to recreate.
- Audit call sites, API exposure, tests, timezone/date handling, birth-time/location requirements, return-moment search bounds, ephemeris provenance, and fallback behavior. A fallback chart must remain visibly provisional and must not be represented as equivalent to a Swiss Ephemeris result.
- Produce separate, versioned return evidence packets and interpretive syntheses. A Solar Return is an annual chart cast for the Sun's return to its natal longitude; a Lunar Return is a monthly-cycle chart cast for the Moon's return to its natal longitude. Keep each return chart distinct from natal placements and current transits.
- Solar Return synthesis should include validated return-chart placements, angles/houses when location semantics are explicit, major aspects/configurations, and annual timing context. Preserve the profection theme as a related timing input, not proof of a return-chart claim.
- Lunar Return synthesis should include validated return-chart placements, aspects, cycle dates, and clearly labeled descriptive themes. Review fixed Moon-sign-to-emotional-tone rules as interpretive policy; do not present them as measured emotional states.
- Test return-cycle boundaries, timezone/DST, leap-day/birthday windows, near-exact return moments, missing data, and deterministic fixtures.
- Integrate both readings through the shared interpretation contract and existing consumers without changing Weather / Forecast / You navigation.

**Implementation status — 2026-12-11**
- Swiss Ephemeris natal calculation now requests Chiron when the binding exposes `SE_CHIRON`; if Chiron calculation is unavailable, the rest of the natal chart remains available and coverage reports the point as absent.
- South Node is derived as the exact ecliptic antipode of the calculated mean North Node. The evidence packet records this as a derived-point source reference, not as an independent ephemeris observation.
- Natal synthesis now emits evidence-linked calculated-point claims for South Node and Chiron.
- Existing Solar/Lunar Return calculators are now carried into return-specific evidence-backed synthesis contracts and exposed additively by `/api/returns`. Full return chart data is retained for both.
- The returns hook now keys its cache by local client date and sends that date to the API.
- Return synthesis explicitly discloses that the current API uses supplied coordinates and does not separately capture a return-location choice.
- The existing annual and lunar return cards now display their corresponding synthesis summaries additively; the dashboard navigation and card structure remain unchanged.

**Sequencing:** finish natal evidence handling and synthesis first; audit and harden existing return calculators next; then add return-specific evidence packets and synthesis adapters. Do not route return charts through natal-only assumptions or let return factors overwrite natal identity claims.

**Exit gate:** South Node and Chiron are either validated and interpreted or explicitly reported unavailable; Solar and Lunar Return calculations are independently verified, provenance-aware, and exposed through the shared synthesis contract with tests proving their time-specific evidence remains separate from natal and transit evidence.

### Workstream 3 — Shared interpretation contract and consumers

- Establish a common presentation contract for natal readings, Grok/model-assisted readings, Oracle chat, and Soul Reading.
- Integrate the synthesis behind existing API response contracts using adapters.
- Keep the current Weather / Forecast / You GUI structure unchanged.
- Audit consumers before changing route payloads.
- Ensure model-generated language cannot introduce unsupported facts.

**Exit gate:** consumer integration tests pass; existing UI behavior and API compatibility are preserved.

### Workstream 4 — Life Weather and deterministic Today Oracle alignment

- Reconcile the current lib/atmosphere and Life Weather contracts with natal synthesis and the master context model.
- Preserve the four-slot chain: What → Why me → How to ride it → Today's move.
- Keep sky/risk scoring persona-neutral; Core/Mask affects personal framing, not underlying sky facts or risk scores.
- Preserve explicit local-date, carryover, no-intervention, missing-data, and evidence-source behavior.
- Avoid duplicating chart/transit calculations.

**Exit gate:** same-sky invariants, four-slot scenarios, carryover, local-date, and no-intervention tests pass.

### Workstream 5 — Provider gateway and model evaluation

- Inventory existing provider implementations and current Grok/xAI/Groq usage.
- Define the provider-neutral model gateway and task contracts.
- Add Groq as an optional adapter only after provider and model capabilities are checked.
- Add a local inference adapter (for example, Ollama or llama.cpp) behind the same contract.
- Benchmark general-purpose, astrology-specialized, and retrieval-augmented approaches.
- Keep provider selection configurable and preserve a deterministic fallback.

**Exit gate:** benchmark report covers quality, grounding, schema compliance, latency, cost, privacy, and operational constraints. No provider becomes mandatory without evidence.

### Workstream 6 — Predictive research engine

- Define prediction targets and outcome adjudication before building predictive claims.
- Generate time-bounded, falsifiable hypotheses.
- Record predictions prospectively and immutably.
- Compare context-only and context-plus-astrology models against appropriate base rates.
- Evaluate calibration and discrimination with sufficient sample sizes.
- Separate exploratory, symbolic, and empirically supported outputs.
- Prevent outcome leakage and retrospective relabeling.

**Exit gate:** reproducible evaluation shows whether added symbolic inputs improve specified tasks; unsupported predictive claims remain explicitly exploratory.

### Workstream 6A — Temporal Intelligence (proposed; implementation deferred)

**Architectural decision:** Treat electional astrology as one engine within a broader Temporal Intelligence capability. Its purpose is not limited to selecting a favorable time for a declared action. It also provides a structured way to scan future periods, generate opportunity hypotheses, and evaluate whether those hypotheses correspond to real-world opportunities and outcomes.

Temporal Intelligence has three cooperating capabilities:

1. **Temporal Observatory:** deterministically scans future astronomical conditions and produces versioned, time-bounded temporal evidence. It describes what configurations are developing without assuming that they represent opportunities.
2. **Opportunity Detector:** evaluates temporal evidence against explicit symbolic rules, relevant natal context, ongoing cycles, and—when available—declared user intentions. It can operate in two modes:
   - **Intent-driven:** search for candidate windows relevant to an undertaking the user is considering.
   - **Open-ended:** surface candidate periods for attention even when the user has not declared a specific undertaking.
3. **Election Engine:** evaluates candidate dates and times for a specific undertaking using an explicit, versioned electional ruleset and location/time-zone-aware chart calculations. It compares candidates and explains both supporting and conflicting factors rather than presenting a guaranteed best time.

**Required separation of concepts:**
- A *temporal condition* is a calculated astronomical or derived symbolic condition.
- A *candidate window* is a time interval that meets declared scanner or ruleset criteria.
- A *detected opportunity* is a hypothesis that a candidate window may be relevant to an activity or domain.
- A *recognized opportunity* is a user-reported or independently observed real-world possibility corresponding to that hypothesis.
- A *realized outcome* is what subsequently happened.

These states must not be collapsed into one success label. A candidate window is not evidence that an event will occur, and symbolic suitability is not empirical probability.

**Core flow:**
- Ephemeris and deterministic time/location services produce temporal evidence.
- A versioned symbolic rule evaluator identifies applicable conditions and candidate windows.
- Personal relevance evaluation may compare candidates with natal evidence and user context.
- Intent-driven election evaluates candidate moments against the declared undertaking and selected tradition.
- The forecast/opportunity registry records the hypothesis before the window begins.
- Outcome tracking records recognition, action, and subsequent outcomes separately.
- Workstream 9 calibration evaluates performance against predeclared criteria and suitable baselines.

**Data and evaluation requirements:**
- Store exact start/end timestamps, time zone, location assumptions, calculation provenance, evidence references, ruleset/tradition/version, issue time, and expiry.
- Preserve alternative interpretations, disqualifying conditions, counterevidence, and missing-data limitations.
- Distinguish selected election moment from broader opportunity window.
- Track user intention, whether a candidate was surfaced proactively or in response to intent, whether the user noticed a corresponding opportunity, whether they acted, and what outcome followed.
- Predefine outcome classes and adjudication rules; retain missed windows and false positives, not only apparent successes.
- Compare personalized windows with generic symbolic windows, calendar/context-only baselines, and suitable control periods. Use prospective evaluation and prevent retrospective relabeling or outcome leakage.
- Treat traditional electional rules as versioned symbolic rules, with tradition and source attribution. Do not silently blend incompatible schools.
- Never describe a symbolic score as event probability. Emit probabilities only where a measurable target and validated evaluation basis exist.

**Boundary with existing work:** Reuse the deterministic ephemeris, evidence packet, provenance, natal synthesis, and predictive-evaluation foundations. Do not create a second astronomical calculator or let an LLM invent chart facts, timestamps, or rule outcomes. Models may explain, compare, and generate explicitly labeled hypotheses; deterministic services remain authoritative for calculations and rule execution.

**Sequencing:** This is a target capability, not the next implementation task. Finish and verify current natal/return evidence synthesis first. Then establish temporal evidence and scanner contracts; build the opportunity registry and prospective evaluation; add intent-driven electional selection as a separate consumer. Do not interrupt the current Phase 2.2 work or add UI navigation for this capability at this stage.

**Exit gate:** reproducible temporal evidence and candidate windows; explicit ruleset and provenance; separate intent-driven and open-ended flows; immutable prospective records; outcome distinctions; timezone/location tests; and evaluation against predeclared baselines. Any claimed predictive advantage requires measured evidence.

### Workstream 7 — Unified context, memory, and identity

- Audit Clerk identity and ownership across user-specific routes.
- Map existing Prisma storage before schema changes.
- Define stable facts, temporary context, goals, user reports, inferences, and outcomes.
- Specify source, timestamps, confidence, correction, expiry, access, and retention.
- Connect feedback streams only after their semantic meaning is explicit.

**Exit gate:** identity and authorization tests pass; no duplicate memory store; data lifecycle and rollback are documented.

### Workstream 8 — Oracle orchestration and experience

- Orchestrate evidence, synthesis, model calls, personal context, and prediction records through typed contracts.
- Implement explicit abstention and insufficient-evidence behavior.
- Share the reasoning substrate across Weather, Forecast, You, Today Oracle, Oracle chat, and Soul Reading.
- Preserve the visible three-tab GUI.
- Keep technical detail available without making every surface a research console.

**Exit gate:** end-to-end tests prove that claims remain traceable across experiences and the same underlying evidence is not silently transformed between surfaces.

### Workstream 9 — Feedback, calibration, and governance

- Separate resonance, usefulness, user-reported outcomes, independently observed outcomes, and calculation correctness.
- Define minimum sample sizes, confidence intervals, bounded updates, audit logs, and rollback.
- Establish privacy and retention rules for model prompts and prediction history.
- Maintain public-facing disclosures consistent with actual system capability.
- Review health, legal, financial, and other high-impact content boundaries.

**Exit gate:** calibration changes are reproducible and reversible; public claims match measured capabilities.

### Workstream 10 — Hardening and release

- Type-check, lint, run focused and full tests, validate Prisma, and build.
- Verify configured runtime integrations only when credentials and services are available.
- Test provider failure, model timeout, malformed output, missing data, and rollback.
- Obtain owner review before merges, migrations, deployment, or other consequential changes.

---

## 7. Feedback and evaluation semantics

Never collapse these signals into one generic feedback score:

1. **Resonance:** the user feels the reading is personally applicable.
2. **Usefulness:** the reading helped the user think or act.
3. **User-reported outcome:** the user says an event occurred.
4. **Observed outcome:** an independently sourced or otherwise verifiable event.
5. **Calculation correctness:** astronomical or deterministic computation matches its reference.
6. **Predictive performance:** a defined forecast scores well against a baseline over a valid evaluation set.

A reading can resonate and still be inaccurate. A forecast can be accurate by chance. A calculation can be correct while its interpretation is unhelpful. Preserve these distinctions in storage, analytics, and product language.

## 8. Safety, public presentation, and research boundaries

Internal research may explore unconventional hypotheses and symbolic associations. It must label them as hypotheses and retain counterevidence. Public-facing language may be concise, evocative, and personally meaningful, but it must not conceal material uncertainty or represent unvalidated predictions as established knowledge.

Astrology must not be used to diagnose illness, infer medical treatment needs, or direct high-impact decisions. Do not present symbolic timing as guaranteed event timing. Do not claim scientific validation, consciousness, or supernatural access without evidence.

The goal is not to artificially weaken the internal engine. The goal is to make the internal engine rigorous enough that the public experience can be compelling without being deceptive.

## 9. Existing documents and reconciliation policy

Preserve, do not overwrite, the historical architecture documents:

- IMPLEMENTATION_ROADMAP.md — original recovery, Today Oracle decision, audit, unified context, feedback/calibration, hardening, and owner-review sequence.
- CURRENT_STATE_AUDIT.md — dated 2026-12-09 audit of the clean-main-based Phase 0/1 baseline; it is not automatically a current-state audit of later local commits.
- FEATURE_DEPENDENCY_MAP.md — dependency map for the audited baseline.
- PERSONAL_ORACLE_TARGET_ARCHITECTURE.md — earlier four-slot target design.
- CANDIDATE_DEPENDENCY_CLOSURE.md and PORT_FEASIBILITY_DECISION.md — source-level findings for the candidate four-slot recovery.
- LIFE_WEATHER_CONTRACTS.md — later Life Weather and deterministic Today Oracle contract work; reconcile its stated phase/stage and test claims against the current branch before treating them as verified runtime behavior.
- BRANCH_RECOVERY.md and TEST_AND_VERIFICATION_REPORT.md — historical branch and baseline evidence.

This master roadmap supersedes the older document only as the high-level destination and execution map. It does not invalidate historical findings. Update status only after inspecting the current source and reproducing relevant tests.

## 10. Immediate next actions

1. Complete the current natal evidence audit and verify the Phase 2.1.1 topology correction against source and focused tests.
2. Inspect all extractChartEvidence() call sites and interpretation consumers; confirm the actual current integration gap.
3. Specify and test the ChartInterpretationSynthesis contract without changing the dashboard.
4. Inventory current model providers and add a provider-neutral gateway design; do not migrate production provider routing yet.
5. Create a small, fixed model-evaluation set before selecting Groq or any local astrology fine-tune.
6. Only after these gates, integrate synthesis into existing interpretation consumers.

**Current implementation priority:** Workstreams 1–2.  
**Model strategy:** evaluate in parallel at the architecture/benchmark level; do not block evidence and synthesis work on model selection.  
**No automatic authorization:** this roadmap does not authorize a push, merge, deployment, database migration, provider migration, or dashboard redesign.
