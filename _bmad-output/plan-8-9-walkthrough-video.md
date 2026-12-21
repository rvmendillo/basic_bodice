---
title: 'Walkthrough video: every feature'
type: chore
ticket: '8-9-walkthrough-video'
created: '2026-12-21'
status: draft
route: oneshot
risk: low
context: ['docs/stories/8-9-walkthrough-video.md', 'scripts/walkthrough.mjs', 'tests/e2e/run.mjs']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent
Traces: Story 8.9 AC1–AC3. Extend the walkthrough script so the video shows every feature up to 1.32.0.

## Boundaries & Constraints
**Always:** use demo data only; seal a made-up vault in the script, as it already does; follow the script's existing `[chapter, voiceover, caption, action]` pattern; reuse selectors and flows from `tests/e2e/run.mjs`.

**Never:**
- Read `notes/notes.enc.json` or any passphrase.
- Change app code.
- Run the full recording. The orchestrator runs it.

</frozen-after-approval>

## Code Map
- `scripts/walkthrough.mjs` chapters (`ch(...)` at lines 35–206):
  - 6 Styles: open the picker and show one card per family tab. Choose the three-panel blazer, the tailored sleeve and the notch collar, and show each pattern briefly.
  - 8 3D: a style draped (mermaid skirt).
  - 11 Class notes: add one made-up `comic/<id>.json` item to the demo vault (see how e2e builds its comic vault). Toggle Book to Comic and show the bubbles.
  - 13 Lock and users: after the lock-screen unlock, open, close and reopen the notes with no prompt.
  - 14: About, then Check for updates (the status line).
- Keep each new beat short (one voiceover line, 2–4 s).
- Do a dry-run check that the script parses (`node --check scripts/walkthrough.mjs`). If the script has a quick/test mode, run it; otherwise run a short Playwright smoke test of only the new actions against the e2e server, in a temp script under the scratchpad.

## Verification
- `node --check scripts/walkthrough.mjs`; `npm run lint`.
