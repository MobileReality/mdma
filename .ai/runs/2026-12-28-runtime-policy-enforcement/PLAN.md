# Enforce an explicit runtime policy (issue #107)

## Tasks

| # | Step | Status | Commit |
|---|---|---|---|
| 1 | Runtime: block denied side effects in `applyAction`, log `policy_violation`, expose the denial; tests | done | see log |
| 2 | Renderers: a denied webhook shows `denied`, not `triggered`; tests | done | see log |
| 3 | Docs and changeset | done | see log |

## Decisions

- **Enforced only when the host passes `policy`.** The default policy stays advisory.
- **`INTEGRATION_CALLED`** -> policy action = `integrationId`, except `'webhook'` -> `webhook_call`. Rules and `defaultEffect` both apply. The same check covers a trigger and a record of a completed call: the store cannot tell them apart, and the denied payload stays in the `policy_violation` entry, so a call that did run is not lost from the log.
- **`ACTION_TRIGGERED`** -> policy action = `actionId`, checked only when some rule names it, in any environment (review round 1: an allow rule for `production` with `defaultEffect: deny` has to block `preview`). For `send_email` and host-defined names this is the only moment before the effect. IDs no rule names are left alone because the store cannot tell a side effect from an ordinary button or form submit.
- **All other action types** are never checked (typing, rendering, approvals).
- **Observing a denial**: `onPolicyViolation` receives every one, also from handlers. Renderers ask `store.checkPolicy(action)` first, through an optional `checkPolicy` prop. Returning the denial from `store.dispatch` was tried and dropped: it breaks the types of hosts that write `onValueChange={(v) => dispatch(...)}` on a React Native `Switch` or wrap `store.dispatch` in React's `act`. Not on the event bus: everything there is treated as having happened, and ag-ui forwards it.
- **Subscribers are notified** of a denial although state is unchanged: hosts mirror the event log from `subscribe` (`mdma-electron/forward-audit.ts`).

## Non-goals

- Default policy, `{{gate.status}}`, validator, splitting `document-store.ts`, refactoring the handler runner or sensitivity tracker.
- A `policy` option on the ag-ui bridge.
- Logging `ctx.policy.enforce` failures; they reach `onHandlerError` as before.

## Validation

`pnpm build`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm biome format <changed files>`
