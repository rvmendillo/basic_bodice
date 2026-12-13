---
title: 'Measurement profiles'
type: feature
status: done
---
## Intent
Dressmakers draft for several people; one measurement set was not enough.
## I/O & Edge-Case Matrix
| Scenario | Expected |
|---|---|
| Delete current | switch to neighbour, Undo toast restores at same place |
| One profile left | Delete disabled |
| Empty name typed | old name kept |
| Duplicate name | "Ana (2)" |
## Tasks & Acceptance
- [x] Profile group (Name, All profiles, Share), profiles sheet (`<dialog>`), new/duplicate/delete/undo
- [x] Each profile keeps rounding, dart option, checkmarks (e2e)
## Review Triage Log
| Finding | Verdict | Action |
|---|---|---|
| Exports did not say whose measurements they are | medium | patched: profile name in titles and file names |
