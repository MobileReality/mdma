---
'@mobile-reality/mdma-parser': patch
---

Mark `ErrorCodes.INVALID_BINDING` and `ErrorCodes.UNRESOLVED_BINDING` as deprecated. The parser never emits them; the validator's `binding-syntax` and `binding-resolution` rules report these problems.
