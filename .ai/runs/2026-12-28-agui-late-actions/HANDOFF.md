# Handoff — agui-late-actions

Plan unreviewed (unattended run). Step 1 done; next: review. Blockers: none.

Review round 2: merge-with-followups, BLOCKING 0. Follow-ups, both also on the base:
- `isOutdated` lets a lone interrupt that names another component claim an action, so a slow answer is dropped when the host resumes that interrupt.
- An action taken with nothing parked can answer an unnamed interrupt of a later run (no resume involved).
- Taste: rename `outlivesResumes`; extract action routing from `bridge.ts`; subject of d088de0 is too long.
