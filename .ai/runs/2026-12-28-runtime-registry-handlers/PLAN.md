# Plan: run registry handlers in createDocumentStore

Unattended run: this plan was not reviewed by the user.

## Tasks

| # | Step | Status | Commit |
|---|---|---|---|
| 1 | Handler runner + sensitivity tracker, wired into the store, with tests | done | 28e453a |
| 2 | formHandler leaves fields without a default unset | done | 662dac7 |
| 3 | Lifecycle docs and changeset | done | 3e5f5ac |

## Decisions

- Only `ACTION_TRIGGERED` reaches `onAction`: it is the only action that carries an `actionId`. `onAction` that forwards the action it is handling (the pattern in examples/mdma/custom-attachable/README.md) does not get it back. Passing every action type would make a click counter (`onAction` dispatching `FIELD_CHANGED`) call itself.
- Precedence of initial values: `initialState` > document defaults > `initialize`. `visible: false` and `disabled: true` from the document cannot be undone by a handler (built-in handlers return constants there). `id` and `type` always come from the document.
- Values from `initialize` are not written to bindings. Built-in handlers return keys like `status` and `page`; writing them would claim flat binding names and turn unresolved bindings into resolved ones. `initialState` still binds what it contains, but where it only repeats a handler's initial value (a saved snapshot), any other component may take over the flat name. The agui bridge took an equal value as already applied, so it now also checks the binding.
- Hooks run after the reducer and before subscribers are notified, so nested dispatches from a subscriber cannot reorder `onStateChange`.
- `ctx.dispatch` inside `initialize` waits until every component of the pass exists, so nothing is lost and redaction knows the whole document.
- Limits per host action: 10 handler-made actions in a row (counted across awaits) and 1000 in one turn of the event loop (bounds fan-out, does not stop a ticking timer). Past them actions are still applied, handlers are skipped, the skip is reported once.
- `onStateChange` is skipped when an action leaves values equal by content, so handlers that derive fields converge.
- Handler failures go to a new `onHandlerError` option. The default console line has no error message, because the message can hold user input.
- Actions a handler dispatches are logged through a stricter redactor (nested keys, copied sensitive values from fields, action payloads, table cells and content of sensitive components, also JSON-escaped or URL-encoded). A field a handler copied a sensitive value into is redacted from then on, for host actions too. Base64 and partial copies cannot be recognized; the guide says so. The host's actor stays readable: it is the audit identity. Host actions keep the log format of today.
- A dispatch to a `sensitive: true` component throws on origin/main (`hashValue(undefined)`). Without a registry this stays as is; with one it is logged redacted, otherwise handlers of sensitive components could never run.

## Non-goals

- Policy enforcement on store actions (#107).
- `packages/validator`, `packages/parser`, docs other than the attachables guide.

## Validation

pnpm build, pnpm typecheck, pnpm lint, pnpm test, pnpm biome format <changed files>
