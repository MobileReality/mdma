# Handoff

Plan was not reviewed by a person (unattended run). Base: `origin/fix/runtime-registry-handlers`.

Review: round 1 changes-requested (allow rule for another environment failed open; fixed in 37fb721), round 2 merge-with-followups, BLOCKING 0.

After the verdict (unreviewed, text only): the webhook docs cover hosts that call the URL from the `trigger` action ID; the changeset asks to upgrade renderers and runtime together.

Follow-ups left open:
- `webhook_call` is a literal in `policy-violation.ts` and `policy-engine.ts`; a shared constant would tie them together.
- Existing gap: a store without a registry logs nested sensitive values in `ACTION_TRIGGERED.payload` in plain text, and so does `policy_violation`.
- The ag-ui bridge has no `policy` option.
- `ctx.policy.enforce` denials are not written to the event log.
