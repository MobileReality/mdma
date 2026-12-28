---
'@mobile-reality/mdma-runtime': minor
'@mobile-reality/mdma-renderer-react': minor
'@mobile-reality/mdma-renderer-vue': minor
'@mobile-reality/mdma-renderer-vanilla': minor
'@mobile-reality/mdma-renderer-react-native': minor
---

`createDocumentStore(ast, { policy })` now blocks the side effects that its policy denies. Until now the policy was only available through `getPolicyEngine()`, and the store applied every action.

A denied action does not reach event bus listeners, handlers or component state. It is logged as `policy_violation` with the usual redaction. The new `onPolicyViolation` option is called for each one, and the new `store.checkPolicy(action)` tells beforehand whether an action is denied.

If you already pass a `policy`:

- `INTEGRATION_CALLED` is checked under its `integrationId`, or as `webhook_call` when that is `webhook`. This includes actions you dispatch to record a call that already ran: a denied one is logged as `policy_violation` instead of `integration_called`.
- `ACTION_TRIGGERED` is checked when a rule, for any environment, names its `actionId`, for example `send_email`.
- `defaultEffect: 'deny'` blocks every `INTEGRATION_CALLED` without an `allow` rule for the environment. It blocks an `ACTION_TRIGGERED` only when some rule names its `actionId`, so an action allowed only in `production` is blocked in `preview`, and other buttons and forms keep working. A policy object without `defaultEffect` that went through `PolicySchema` has `deny`.
- Typing, rendering and approvals are never blocked.

If you do not pass a `policy`, nothing changes. The default policy is still not enforced, because it denies webhooks in `preview`, the default environment. Pass `policy: createDefaultPolicy()` to enforce it.

Upgrade the renderers together with the runtime: they call `store.checkPolicy`, which older stores do not have. A custom implementation of the `DocumentStore` interface has to add it.

The webhook renderers show "Webhook: denied" when the policy blocks the trigger. Block renderers receive a new optional `checkPolicy` prop; variants of `custom` blocks do not, and can call `checkPolicy` on the store. A Vue renderer that lists its props by hand instead of using `blockRendererProps` should add it, otherwise Vue renders it as an attribute.
