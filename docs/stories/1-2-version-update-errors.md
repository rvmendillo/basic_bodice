---
title: 'Version, update notice, error reporting'
type: feature
status: done
---
## Intent
Users of an installed PWA never knew a new version had arrived; uncaught errors failed silently.
## Tasks & Acceptance
- [x] `js/version.js`, `sw.js`, `package.json` -- one version, unit test keeps them equal
- [x] `js/app.js` -- toast component; Reload toast on `controllerchange` (not on first install); `reg.update()` on return to foreground; error/unhandledrejection toast, rate-limited
- Uncaught error shows "Something went wrong… saved" (e2e).
## Review Triage Log
| Finding | Verdict | Action |
|---|---|---|
| A later toast replaces a persistent Reload toast | low | rejected: next reload applies the update anyway (network-first) |
