# Implementation Roadmap

**Status:** Proposed sequence; product and architecture changes remain subject
to owner approval.
**Starting branch:** `clean-main` via `merlin/personal-oracle-integration`

## Completed

### Phase 0 — Repository recovery assessment

- Fetched and recorded remote refs.
- Confirmed `origin/clean-main` as remote default.
- Verified that `clean-main` has no common ancestor with `origin/main` or the
  two Today development refs.
- Created the working branch from the verified clean-main HEAD.
- Recorded candidate Today Brief files and the no-blind-merge decision in
  [BRANCH_RECOVERY.md](./BRANCH_RECOVERY.md).
- No development code was recovered.

### Phase 1 — Baseline validation

- Ran tests, lint, TypeScript, Prisma validation, and production build.
- Recorded failures and limitations in
  [TEST_AND_VERIFICATION_REPORT.md](./TEST_AND_VERIFICATION_REPORT.md).
- No application code was changed.

## Next phases

### Phase 2 — Today Oracle recovery decision

**Gate:** Before code changes, review the dependency findings in
[CURRENT_STATE_AUDIT.md](./CURRENT_STATE_AUDIT.md) and
[FEATURE_DEPENDENCY_MAP.md](./FEATURE_DEPENDENCY_MAP.md).

1. Compare candidate deterministic Today Oracle contracts with the current
   pressure, transit, identity, and dashboard contracts.
2. Exclude database binaries and do not import the optional LLM polish as a
   substitute for deterministic reasoning.
3. Select a minimal coherent port or defer it if its required data contracts
   would require a broad subsystem replacement.
4. Add focused tests for the eight requested scenarios, including supportive,
   mixed, carryover, multi-domain, and no-intervention cases.
5. Accept only if the four slots form a comprehensible evidence-based chain and
   timing/confidence are supported by actual inputs.

### Phase 3 — Full architecture and dependency audit

1. Validate the paths in the current-state inventory with component/route tests
   where available.
2. Mark each system as runtime-verified only after exercising its user-visible
   path; otherwise retain the current unverified status.
3. Record route identity, data contracts, storage, providers, error behavior,
   duplicated calculations, and exposed UI.
4. Review the current branch's missing Future Sight, journal, numerology, and
   speech-recognition capabilities separately from recovered branch work.

### Phase 4 — Unified context and memory plan

1. Define versioned, typed contracts for chart provenance, transit facts,
   domain scores, Core/Mask, context retrieval, feedback semantics, confidence,
   and guidance.
2. Resolve identity/authorization across user-specific routes.
3. Map existing Prisma storage before proposing any schema changes.
4. Document migration and rollback before any destructive persistence change.

### Phase 5 — Feedback and forecast validation

1. Separate user-perceived relevance/usefulness from outcome and calculation
   correctness.
2. Connect only explicitly defined feedback signals to calibration.
3. Specify minimum sample sizes, bounds, audit history, and rollback.
4. Evaluate historical outcomes without claiming scientific validation of
   symbolic event prediction.

### Phase 6 — Hardening

- Add regression tests for changed behavior.
- Re-run type-check, lint, relevant tests, Prisma validation, and build.
- Resolve baseline failures separately from feature regressions.
- Verify configured-runtime paths only when credentials and services are
  available; do not substitute fake success.

### Phase 7 — Owner review

- Report exact changes, test results, unresolved gaps, and migration impact.
- Do not merge to `clean-main`, deploy, or perform destructive migrations
  without explicit owner approval.
