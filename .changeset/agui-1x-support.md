---
'@mobile-reality/mdma-agui': minor
---

Support AG-UI 1.x next to 0.0.x: the `@ag-ui/client` and `@ag-ui/core` peer ranges are now `>=0.0.30 <0.1.0 || ^1.0.0`. `MdmaActivity.detail` stays a string when a tool result arrives as content parts: each part goes on its own line and a non-text part shows as its type, such as `[image]`. Interrupt resumes now send the `status: 'resolved'` that AG-UI requires; the 1.x `HttpAgent` refuses to send a resume without it.
