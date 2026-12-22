## Why
Story 10.11 (docs/stories/10-11-walkthrough.md). The user asked for "a walkthrough tips, instructions, and demo" and for the walkthrough to be "as interactive as possible".

## What Changes
- A guided tour of each layout. Each step rings one control and waits for the user's own tap on the controls that move between screens; Show me makes the tap.
- The tour is offered once per layout at the first start, and About › Take the tour runs it again.
- About › How to use lists the same steps as instructions.
- `js/tour.js` loads on first use.

## Constitution check
- I: nothing of the notes appears in the tour or the instructions.
- II: `js/tour.js` and the wiring are tested to 100%.
- III: no drafting changes.
- IV: portrait and landscape, 44 px targets, focus and live text, axe-clean, reduced motion; the tour works offline once loaded (cached with the on-demand files).
- V: the tour's text goes in with `textContent`, never `innerHTML`. Only a "toured" flag is stored.
- VI: no face data.

## Impact
- `js/tour.js` (new), `js/app.js`, `index.html`, `css/styles.css`, `js/offline.js`, tests, docs.
