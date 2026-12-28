---
'@mobile-reality/mdma-cli': patch
---

Add TrustedRouter to the providers of the prompt builder (`mdma create`), next to OpenRouter. Switching provider no longer carries the API key of the previous one over when none is saved for the new one.
