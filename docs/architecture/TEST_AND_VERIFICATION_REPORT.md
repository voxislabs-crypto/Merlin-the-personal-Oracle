# Test and Verification Report

**Checked:** 2026-12-09
**Branch:** `merlin/personal-oracle-integration`
**Baseline commit:** `726c2fef18a50a67d2f8fe4b37cda3a94fa5bd64`
**Runtime:** Node `v24.22.3`, npm `11.19.1`

These are baseline results before application-code changes. Failures are
recorded as existing checkout state, not attributed to this work.

| Check | Result | Details |
| --- | --- | --- |
| `npm test -- --runInBand` | Failed | 15 suites: 12 passed, 3 failed. 82 tests: 66 passed, 16 failed. |
| `npm run lint` | Passed with warnings | Exit code 0; 234 warnings. The script invokes deprecated `next lint`. |
| `npx tsc --noEmit` | Passed | The compiler updated tracked `tsconfig.tsbuildinfo`; that generated cache change was restored. |
| `npx prisma validate` | Passed | Prisma schema is valid. |
| `npm run build` | Failed | Next.js compiled successfully, then failed collecting page data for `/api/stripe/webhook` because Stripe was initialized without an API key or authenticator. |

## Existing test failures

- `tests/mbti-forecast-integration.test.ts`: 7 failures involving expected
  transit tags/lunar-phase data and MBTI-enhanced forecast fields.
- `tests/hooks/useBirthChart.test.tsx`: 7 failures involving expected hook
  results, error state, callbacks, validation, and auto-calculation.
- `tests/mbtiFusion.test.ts`: 2 failures where calculated MBTI dimensions did
  not match the test expectations.

The failures were observed, not diagnosed or changed during baseline
verification.

## Build and environment notes

- `npm run build` ran Prisma Client generation successfully (Prisma Client
  `5.22.0`) and Next.js `15.5.9` compilation succeeded.
- Static/page-data collection then failed at the Stripe webhook route due to
  missing Stripe runtime configuration. No credentials were added or modified.
- The build also logged that `XAI_API_KEY` was not configured and that
  interpretations would use a fallback; this was not the build-stopping error.
- Lint emitted a deprecation notice for `next lint` and exited successfully.

No source changes, deployment, or database migration were made for these
checks.
