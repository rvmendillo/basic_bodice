---
title: 'Quality gates'
type: chore
status: done
---
## Tasks & Acceptance
- [x] `eslint.config.js` -- recommended + no-var, prefer-const, eqeqeq (found 4 issues, fixed)
- [x] `tests/e2e/run.mjs` + `server.mjs` -- 82 browser checks incl. axe-core on every view/sheet, light and dark
- [x] `.github/workflows/ci.yml` -- lint, unit, e2e; deploy to gh-pages only after pass, default branch only
## Review Triage Log
| Finding | Verdict | Action |
|---|---|---|
| axe: secondary text, iOS blue/red, tab labels below 4.5:1 | high | patched: iOS increased-contrast colours |
| axe: tab bar not a landmark, empty table header, unfocusable scroll region | medium | patched |
| `.install-hint{display:flex}` overrode `hidden` | medium | patched: global `[hidden]` rule |
