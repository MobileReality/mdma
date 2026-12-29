---
'@mobile-reality/mdma-validator': minor
---

Warn about bindings whose target does not exist, such as `{{user_eamil}}` (`binding-resolution` rule). Pass the new `priorMessages` option to check against earlier messages; `validateConversation` does so itself. Without it only likely typos and unknown fields of components in the document are reported. The ID auto-fix now also updates bindings with a hyphenated field name.
