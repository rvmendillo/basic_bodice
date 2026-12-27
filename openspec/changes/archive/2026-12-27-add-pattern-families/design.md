## Context
Styles live in `js/styles/` (data in `catalog.js`, drafting in family modules via `ops.js`) and in Swift under `BodiceKit/Styles`. Values come from `docs/stories/10-8-new-pattern-families.md`.

## Decisions
- One module per family: `pants.js`, `stretch.js`, `bustier.js`, `kids.js`, plus `variations.js`; Swift mirrors them.
- Metric styles carry `units: 'cm'`; drafting runs in cm, display follows the user's unit.
- Provenance uses the existing `fromNotes` field; `false` means not from the notes.
- Grading and enlargement are data tables applied to a drafted block.
- Where the notes conflict (jeans hip inseam, swimsuit front hip), the formula wins and the step says so.

## Risks
- The infant bodice block pages are missing, so toddler and children bodices wait for them; they ship with the junior block steps until then.
