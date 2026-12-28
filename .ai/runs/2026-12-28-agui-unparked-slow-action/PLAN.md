# agui: unparked slow action

## Tasks
| # | Step | Status | Commit |
|---|---|---|---|
| 1 | Tag documents and parked sets with their run; require a match for unnamed interrupts; tests, README | done | this commit |

## Goal
An action taken while nothing is parked answers a later run's interrupt only if that interrupt names its component.

## Design
- A run is an opaque token per AG-UI `input` object, dropped at RUN_FINISHED / RUN_ERROR. `input` is the same object for every event of one `runAgent` call, so overlapping runs stay apart; dropping it covers several runs in one stream, and agents that pass no `input`.
- Rejected: a counter on RUN_STARTED. It needs a new subscriber hook in the exported types and mislabels overlapping runs.
- The run that last streamed a document owns it. The action captures it when it is taken.
- With no named interrupt the action is dropped, like one from an older document.

## Non-goals
Public API, other packages, refactoring, a second changeset.

## Validation
pnpm build; pnpm typecheck; pnpm lint; pnpm test; pnpm biome format <changed files>
