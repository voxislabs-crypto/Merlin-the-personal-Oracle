# Branch Recovery

**Checked:** 2026-12-09
**Repository:** `voxislabs-crypto/Merlin-the-personal-Oracle`
**Starting point:** `origin/clean-main`

## Verified branch state

`git fetch origin` completed successfully. The remote symbolic `HEAD` points to
`origin/clean-main`. The worktree was clean before inspection.

| Ref | Commit | Date | Subject |
| --- | --- | --- | --- |
| `origin/clean-main` | `726c2fef18a50a67d2f8fe4b37cda3a94fa5bd64` | 2026-11-16 | Initialize Grok Build handoff notes for astrology tree |
| `origin/main` | `1feda95ce4ebdadfa419aa64631473aea6f9aa2d` | 2026-11-16 | Merge branch 'forecast-horizon-curve' |
| `origin/today-move-compose` | `e62631f629657395558355a81d7497c337db7040` | 2026-10-13 | fix: stop chat moves from defaulting to a private note |
| `origin/today-brief-type-style` | `bc6bca5bda4862a5967257043ef7c84b5cec12dc` | 2026-11-16 | feat: polish the today brief from the evidence on the card |

The local working branch `merlin/personal-oracle-integration` was created at
the verified `origin/clean-main` commit.

## History findings

- `origin/clean-main` has **no common ancestor** with `origin/main`,
  `origin/today-move-compose`, or `origin/today-brief-type-style`.
- The two Today development refs are related: `today-move-compose` is the
  merge base of `today-brief-type-style`.
- `origin/main` contains the `today-brief-type-style` tip and the
  `today-move-compose` tip in its history.
- The large left/right commit counts between `clean-main` and the development
  refs are not meaningful as ordinary ahead/behind counts because the histories
  have no shared base.

This means the checked-out default branch is an isolated history relative to
the apparent development and mainline histories. A normal merge or blind
cherry-pick strategy is unsafe; recovery must be reviewed as a deliberate
file-level port.

## Today Brief recovery evidence

The following files are absent from `origin/clean-main` and present on the
development refs:

- `app/api/today-brief/route.ts`
- `hooks/useTodayBriefPolish.ts`
- `lib/atmosphere/today-oracle/personal-ai.ts`
- `tests/api/today-brief-route.test.ts`

The later `today-brief-type-style` ref additionally contains:

- `lib/atmosphere/today-brief-evidence.ts`
- `tests/atmosphere/today-brief-polish.test.ts`

The candidate branch also includes binary `.dropstone` database files in its
tree differences. These must not be copied into the integration branch without
a separate, explicit review; no database contents were inspected.

## Recovery decision and next steps

**No code has been recovered yet.** Keep `clean-main` as the required starting
point, and do not merge `origin/main` or either development branch wholesale.

Before porting Today Brief, inspect its route, synthesis inputs, persistence and
dashboard call sites against the current `clean-main` contracts. Port only a
coherent, necessary source-and-test set, resolve dependencies explicitly, and
run focused tests. Reassess the baseline failures separately rather than
silently treating them as regressions from recovery.

No deployment, database migration, or merge to `clean-main` was performed.
