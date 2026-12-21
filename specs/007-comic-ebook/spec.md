# Feature 007: Comic ebook

Story: docs/stories/8-4-comic-ebook.md.

## Requirements
- FR-001: Book | Comic toggle in the notes ebook; panels with two characters and speech bubbles.
- FR-002: Original SVG characters, 3 poses each.
- FR-003: Sealed dialogue per page, with a rule-based fallback from the page text.
- FR-004: Two voices, sealed Opus 16 kbps mono in MP4 per bubble (AAC before 1.32.0); played in order.
- FR-005: A sealing script that reads the passphrase only from the environment.
- FR-006: New class pages sealed in the notes.

## Success
Comic pages render and play in both orientations, offline; `npm run check` 100%.
