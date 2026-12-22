## Why
Story 10.2 and story 10.3 (docs/stories/10-2-notes-split.md, docs/stories/10-3-download-packages.md): one 32 MB sealed file meant every approval re-published everything; the voices downloaded even when unused; offline storage was all or nothing; 28 class-note photos were missing.

## What Changes
- Vault v4: a small users file plus sealed parts (notes, voice, comic); parts load on use.
- About › Downloads: per-package download and remove; downloads kept across updates.
- The missing photos sealed; the notes organised by topic with contents.

## Impact
- `js/vault.js`, `js/app.js`, `js/offline.js`, `sw.js`, `scripts/notes-*.mjs`, `scripts/build-pages.mjs`, `notes/*.enc.json`, tests, docs.
