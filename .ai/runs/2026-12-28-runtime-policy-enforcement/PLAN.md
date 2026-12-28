# Enforce an explicit runtime policy (issue #107)

## Tasks

| # | Step | Status | Commit |
|---|---|---|---|
| 1 | Runtime: block denied side effects in `applyAction`, log `policy_violation`, expose the denial; tests | todo | |
| 2 | Renderers: a denied webhook shows `denied`, not `triggered`; tests | todo | |
| 3 | Docs and changeset | todo | |

## Decisions

- **Enforced only when the host passes `policy`.** The default policy stays advisory.
- **`INTEGRATION_CALLED`** -> policy action = `integrationId`, except `'webhook'` -> `webhook_call`. Rules and `defaultEffect` both apply. The same check covers a trigger and a record of a completed call: the store cannot tell them apart, and the denied payload stays in the `policy_violation` entry, so a call that did run is not lost from the log.
- **`ACTION_TRIGGERED`** -> policy action = `actionId`, but only an explicit rule denies. For `send_email` and host-defined names this is the only moment before the effect. `defaultEffect` is skipped because the store cannot tell a side effect from an ordinary button or form submit.
- **All other action types** are never checked (typing, rendering, approvals).
- **Observing a denial**: `store.dispatch` returns it (renderers), `onPolicyViolation` receives every one (hosts, handler dispatches). Not on the event bus: everything there is treated as having happened, and ag-ui forwards it.
- **Subscribers are notified** of a denial although state is unchanged: hosts mirror the event log from `subscribe` (`mdma-electron/forward-audit.ts`).

## Non-goals

- Default policy, `{{gate.status}}`, validator, splitting `document-store.ts`, refactoring the handler runner or sensitivity tracker.
- A `policy` option on the ag-ui bridge.
- Logging `ctx.policy.enforce` failures; they reach `onHandlerError` as before.

## Validation

`pnpm build`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm biome format <changed files>`
