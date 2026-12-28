# Plan — agui-late-actions

**Goal:** Settle every action that outlives its interrupt set without answering a wrong interrupt or starting a refused run.
**Branch:** fix/agui-late-actions (base origin/fix/agui-inflight-resume-actions)

## Tasks

| Step | Title | Status | Commit |
| ---- | ----- | ------ | ------ |
| 1 | Failing real-agent tests, routing fix, README | done | this commit |

## Validation

1. `pnpm build`
2. `pnpm typecheck`
3. `pnpm lint`
4. `pnpm test`
5. `pnpm biome format` on changed files

## Context

- An action "belongs" to one parked set: the set at action time, or, for a document the running resume streamed first, the set that resume parks on. Against any other set it may answer only an interrupt that names its component.
- A counter of retired sets tells "initial run still streaming, then parks" (allowed) from "a set came and went" (named only).
- Held actions record named matches first, then the fallback; the resume starts a macrotask later so unmatched messages travel with it.
- Unmatched answer from a new document: message without a run while interrupts are pending, else a user turn. Older documents keep the documented drop.
- For held answers the fallback never takes an interrupt that names another component, even a lone one.

## Non-goals

- Public API, other packages, React gate, examples; retry under a known message id.
- Fast actions with no match on a pending set (base behaviour).
