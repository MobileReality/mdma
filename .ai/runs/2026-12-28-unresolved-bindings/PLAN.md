# Report unresolved bindings (#109)

Plan was not reviewed by a user (unattended run).

## Tasks
| # | Step | Status |
|---|---|---|
| 1 | Rewrite `binding-resolution`, add `priorMessages`, enable the rule, tests | done |
| 2 | Deprecate unused parser codes, guide, changesets, demo caller | done |
| 3 | Verify, base failure, before/after on repo documents, review | in progress |

## Decisions
- Nothing said about earlier messages: report only near-matches of known names and unknown fields of in-document forms/tables. Blueprints bind to host data (`{{escalation_history}}`), so strict-by-default gives false alarms.
- `priorMessages` carries markdown, because `priorComponentIds` has no field names and `{{field_name}}` is legitimate.
- `validateConversation` passes `priorMessages`, not `priorComponentIds`: the latter also turns on regeneration errors in `flow-ordering`.
- The rule re-runs after auto-fix, because fixes rename IDs and repair bindings.
- Parser codes kept and deprecated: a parser sees one document, so emitting would restore the false alarms; removing breaks importers.
- CLI stays in the default mode: a file can still rely on host data.

## Non-goals
`unreferenced-components`, runtime, other docs, model evals.

## Validation
`pnpm build`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm biome format <changed>`
