# Bielik review follow-ups (PR #115)

## Tasks
| # | Step | Status | Commit |
|---|---|---|---|
| 1 | bielik.ts: neutral placeholders in the data-source ref example | done | see log |
| 2 | paths.ts: empty = default; compare resolved paths | done | see log |
| 3 | report.ts: throw when no model qualifies | done | see log |

## Non-goals
Ledgers, results, REPORT.md files, prompt matrix, other variants, evals. No opt-in support in report.ts. No model runs.

## Decisions
- `resolve(ROOT, value)` rather than `join`: strips the trailing slash, so `results/` compares equal. Side effect: an absolute BENCH_RESULTS_DIR is now used as given instead of being nested under the package.
- report.ts throws, as score.ts and run.ts do, before anything is written.

## Validation
pnpm build; pnpm typecheck; pnpm lint; pnpm test; pnpm biome format <changed files>; goal-level checks from the brief.
