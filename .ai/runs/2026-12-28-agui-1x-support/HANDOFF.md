# Handoff
Plan was unreviewed (unattended run). Baseline: conformance typecheck fails on AG-UI 1.0.8 because `ToolCallResultEvent.content` is `string | ContentPart[]`.

All steps done, Verify green, review round 1: merge-with-followups, 0 blocking.

## Follow-ups (not fixed)
- `bridge.ts` `handleAction`: a run parked on two or more interrupts cannot be resumed, because AG-UI wants all of them answered in one call. Same on 0.0.57. `resumeMode: 'user-turn'` fails the same way with one parked interrupt.
- `AguiResumeEntry` lacks `status`, so hosts writing a custom `resume` can build an entry that 1.x rejects.
- `real-agent.test.ts`: the doc-block on `scriptedAgent` is redundant.
