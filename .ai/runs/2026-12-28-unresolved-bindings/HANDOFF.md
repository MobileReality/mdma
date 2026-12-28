# Handoff

Round 1: do-not-merge, 1 blocking (component ID taken as a typo of its host data), fixed. Round 2: merge-with-followups, 0 blocking.
Post-verdict, unreviewed: strict near-match when earlier messages are unknown.

Open follow-ups
- A form shown again under the same ID with fewer fields warns by default for a field only the earlier version had.
- Earlier messages fenced with `~~~mdma` or "``` mdma" are skipped by the extractor, so bindings to them are reported.
- An unclosed block in the current document can cause a second finding.
- `docs/getting-started/architecture.md:142` describes only component IDs.
