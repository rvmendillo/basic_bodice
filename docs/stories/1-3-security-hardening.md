---
title: 'Security hardening'
type: chore
status: done
---
## Intent
Share links bring outside text into the page; add defence in depth.
## Tasks & Acceptance
- [x] `index.html` -- CSP meta: self only, no inline script/style, `object-src 'none'`, `base-uri 'self'`, `form-action 'none'`
- [x] escape audit: every interpolated string goes through `esc()`; links `rel=noopener`
- e2e: `<img onerror>` share name renders as text; zero `securitypolicyviolation` events in all flows.
