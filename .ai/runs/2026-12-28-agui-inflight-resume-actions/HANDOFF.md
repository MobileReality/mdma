# Handoff
Plan was not reviewed by a user (unattended run). Step 1 done; awaiting review.

## Review follow-ups (round 2, merge-with-followups, 0 blocking)
1. bridge.ts handleAction: slow `onAction` started before the resume and settled after it lets an older document's action answer an unnamed interrupt. Same on base.
2. A held action matching no interrupt opens its user turn before the resume released with it; the client rejects that run. Base is worse.
3. A retry that streams a document under an already seen message id: its early answer is ignored.
4. `handleAction` is about 65 lines; extract the hold loop.
