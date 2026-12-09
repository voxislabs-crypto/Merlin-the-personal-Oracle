# Personal Oracle Target Architecture

**Status:** Proposal for review; not an implementation authorization
**Checked against:** Current `clean-main`-based branch, 2026-12-09

## Design goal

Keep Merlin's astronomy and defined scoring deterministic, connect existing
services through small typed contracts, and produce one understandable
personal interpretation. The four visible slots remain:

1. **What** — current supported conditions in plain language.
2. **Why me** — relevant natal placement and personal context.
3. **How to ride it** — stance that follows from the evidence.
4. **Today's move** — one justified action, restraint, or no recommendation.

The slots should be one reasoning chain, not four unrelated templates. The UI
should not turn a heuristic intensity or friction score into event probability.

## Proposed flow

```text
Authenticated user + birth chart
  -> deterministic astronomy and transit facts
  -> typed interpretation context
       - chart provenance and calculation source
       - dated transit facts, orbs, and timing provenance
       - affected domains and their evidence
       - Core/Mask interpretation with confidence
       - carried-forward facts and timestamped check-ins, if relevant
       - confidence and uncertainty
  -> deterministic domain/pressure scoring and intervention eligibility
  -> four-slot synthesis with source references
  -> optional language rendering, bounded by the deterministic facts
  -> user feedback with explicit semantic type
```

This is a contract direction, not a request to combine all current code into a
single service. Reuse the calculation engine, predictive transit builder,
pressure engine, user-context service, and feedback records only after each
contract has been checked against the audit.

## Synthesis rules

- The deterministic layer owns chart calculations, transit facts, timing,
  scoring, domain selection, and whether an intervention is justified.
- `What` must be traceable to current transit facts and distinguish supportive,
  challenging, mixed, and continuing conditions.
- `Why me` must cite the affected natal placement and use Core/Mask only where
  it explains an individual response.
- `How to ride it` expresses the stance implied by the prior evidence; it must
  not introduce a second assignment.
- `Today's move` is one conclusion, including deliberate non-action when
  warranted. It must not be a generic task or a restatement of `What`.
- Carryover reflects the actual transit window, not a midnight reset.
- Omit timing when no timing data supports it. Lower confidence and shorten the
  copy for mixed or weak signals.
- Technical astrology remains available as optional detail.
- An LLM may render or synthesize only after deterministic evidence and
  eligibility are fixed. It must not invent chart facts, confidence, domains,
  timing, or intervention need; it is not a substitute for weak deterministic
  reasoning.

## Personal context and feedback boundaries

Do not introduce a second memory store. First resolve authenticated identity
and data ownership across current routes, then map existing Prisma records.
Future context retrieval should distinguish stable facts, temporary
circumstances, goals, historical experiences, inferred patterns, user
interpretations, and outcomes. Each retained item should have source,
observation/update timestamps, confidence where appropriate, and explicit
correction/expiry behavior. Never silently persist an inference as a fact.

Keep feedback categories distinct:

- relevance / resonance (the reading felt applicable),
- usefulness (the reading helped),
- user-reported outcome (what the user says happened),
- independently measurable calculation correctness.

Do not treat satisfaction feedback as predictive accuracy. Calibration changes
must use a documented minimum sample, bounded updates, provenance, and a
rollback strategy.

## Safety and integration constraints

- Keep health-related content in a non-diagnostic, non-predictive boundary;
  astrology must not infer illness, injury, or treatment needs.
- Reconcile route identity with Clerk before context or feedback is shared.
- Keep provider selection behind one reusable interface if and when providers
  are consolidated; do not make a provider migration part of the first Today
  Oracle integration.
- Do not add agents, new persistence systems, destructive migrations, or
  deployment steps to this first integration.
- The candidate four-slot engine depends on an atmosphere contract not present
  on this branch. Review and port its minimal coherent deterministic
  dependencies only after the current contract and recovery plan are reviewed.
