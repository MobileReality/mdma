Plan was not reviewed by a user (unattended run). See PLAN.md for the design.

Final review: merge-with-followups, BLOCKING 0. Follow-ups, not fixed:
1. isOutdated compares only componentId, so an answer to a new document that reuses an id is dropped
   when given while the resume runs.
2. `resuming` is cleared when runAgent settles, not on RUN_FINISHED.
3. No test for a failed resume of a lone interrupt, or for an abort.
