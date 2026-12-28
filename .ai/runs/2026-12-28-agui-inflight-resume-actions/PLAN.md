# agui: actions around an in-flight resume

## Tasks
| # | Step | Status | Commit |
|---|---|---|---|
| 1 | Bind each action to its document and run; end the resume at RUN_FINISHED; tests; README | done | the `fix(agui)` commit on this branch |

## Design
- A resume remembers the messages its run streamed first (`newMessageIds`, per attempt). An action from any other message that matches the resumed set is a repeat and is ignored.
- Every other action during a resume is held, then matched against what the run parked on; one from an older document only by an explicit name. A failed resume drops it.
- Held actions are released in a macrotask after RUN_FINISHED: HttpAgent sets `pendingInterrupts` only after all subscribers saw the event (checked by experiment). Waiting for the `runAgent` promise would tie it to the response closing.

## Non-goals
Public API, other packages, the React approval gate, examples.

## Validation
pnpm build; pnpm typecheck; pnpm lint; pnpm test; pnpm biome format <changed files>
