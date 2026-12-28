---
'@mobile-reality/mdma-runtime': minor
'@mobile-reality/mdma-attachables-core': patch
'@mobile-reality/mdma-agui': patch
---

`createDocumentStore(ast, { registry })` now runs the registered handlers. Until now the option was accepted and ignored.

- `initialize` provides the initial state of a component, at creation and when `updateAst` adds one. `initialState` and defaults from the document win over it, a handler cannot undo `visible: false` or `disabled: true`, and its values are not written to bindings.
- `onAction` runs for `ACTION_TRIGGERED`, and `onStateChange` runs after the values of the component change. For a `custom` block, the handler registered under its `name` is used.
- A handler that throws or rejects never loses the store update. The new `onHandlerError` option receives the error; without it, `console.error` names the component and the hook. Handlers that keep triggering each other are stopped after 10 actions in a row or 1000 in one burst.
- Sensitive values that a handler copies into an action are redacted in the event log. In a store with a registry, an action on a `sensitive: true` component is logged redacted instead of throwing.

Custom handlers that never ran start running with this release. Check that their `onAction` acts only on the action IDs it knows: everything it dispatches reaches the event bus and the log.

If you already pass a registry with the core handlers, component values gain their initial entries: `status` and `approvals` on approval gates, `status` and `lastResult` on webhooks, `dismissed` on callouts, the sort and page fields on tables, and one entry per tasklist item. Tasklist items with `checked: true` now start checked, unless the block was still streaming when it first parsed.

`formHandler.initialize` leaves fields without a `defaultValue` out of `values`, as the store does, instead of returning `''` or `false`.

`@mobile-reality/mdma-agui` applies shared state from the agent also when it equals the initial value of a core handler. Upgrade it together with the runtime: an older version leaves such fields without a binding and a log entry.
