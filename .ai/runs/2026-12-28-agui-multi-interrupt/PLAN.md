# Resume a run parked on several interrupts with one call

## Tasks
| # | Step | Status | Commit |
|---|---|---|---|
| 1 | Hold decisions per parked set, send one resume; tests, README, changeset | done | see git log |

## Design
- `parked-interrupts.ts` holds one parked set: all interrupts, those still waiting, and the decisions.
- An action first matches interrupts naming its component (answered ones included, so a re-answer
  replaces), then interrupts it already answered, and only then the lone waiting interrupt.
- A resume that ends without RUN_FINISHED failed: `runAgent` resolves on RUN_ERROR and on abort, so
  a rejection alone is not enough. The set comes back as waiting with its decisions kept.

## Non-goals
- user-turn mode, `onAction` false, custom `resume`, exported types, expiry handling, auto-cancel.

## Validation
pnpm build, pnpm typecheck, pnpm lint, pnpm test, pnpm biome format <changed files>
