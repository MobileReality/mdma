---
'@mobile-reality/mdma-agui': patch
---

Resume a run parked on several interrupts with one `runAgent({ resume })` that carries every decision. AG-UI refuses a resume that leaves a pending interrupt out, so the bridge now keeps each decision until all of them are answered. If the resume fails, the decisions are kept and the interrupts are listed as waiting again.
