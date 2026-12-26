---
title: 'New pattern families: pants, stretch, bustier, kids, variations'
type: feature
ticket: '10-8-new-pattern-families'
created: '2026-12-26'
status: in-progress
baseline_revision: '96214cc'
route: full
route_source: auto
risk: medium
review: thorough
review_source: pinned
lenses_ran: []
review_loop_iteration: 0
context: [docs/stories/10-8-new-pattern-families.md, openspec/changes/add-pattern-families/proposal.md]
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

The class notes add pants, stretch fabrics, bustiers and children's wear. The app cannot yet draft any of them. Each family gets drafted from the client's measurements in the web app and natively, with steps, pieces and exports. Neckline and sleeve variations that are not from the notes are badged "Not from class notes". The user approved the plan and asked to build every feature first, then run one thorough BMAD review.

Success signal: each new style drafts at the notes' standard size, and the tests check the notes' worked numbers (for example jeans waist outseam 7 3/8, junior bodice front bust 18.5 cm).

**Always:** values as transcribed in the story; parts the notes leave open follow standard practice and say so (`fromNotes: 'standard'`); variations not from the notes are `fromNotes: false`.
**Never:** change the vault, lock or user formats; touch the Studio render (story 10.7).

</frozen-after-approval>

## Code Map

- `js/styles/skirts.js`: reuse `step`, `fmtIn`, `BACK`/`FRONT`, `styleMeasures`, and `draftSkirtStyle(list)`; a style's `fields` add its own measurements (as culottes do with `riser`).
- `js/styles/draft.js`: `STYLES` list; the skirt-garment branch drafts through `draftSkirtStyle`. Add the new lists.
- `js/styles/index.js`: `FAMILIES` and `garmentOf`. Pants take the skirt measurements (waist, hip, waist–hip level).
- `js/styles/catalog.js`: the picker's data; `tests/styles.test.mjs` checks it against `STYLES`.
- `js/styles/ops.js`: `P`, `dist`, `smooth`, `area`.
- Swift parity: `ios/BodiceKit/Sources/BodiceKit/Styles/`.

## Tasks

- [ ] 10.8a `js/styles/pants.js`: pleated pants, jeans, bootleg, low waist, plus jeans pieces (pocket, facing, fly); family `pants`; tests
- [ ] 10.8b `js/styles/stretch.js`: bias bodice, fitted sleeve, swimsuit (3 backs), butterfly sleeve
- [ ] 10.8c `js/styles/bustier.js`: contour fit (on Style 4), with cup
- [ ] 10.8d `js/styles/kids.js`: cm skirt blocks for 3 age groups and variations; junior girls bodice; pants block; sleeve block; grading and enlargement tables
- [ ] 10.8e `js/styles/variations.js`: necklines and sleeves, `fromNotes: false`, badge
- [ ] 10.8f Swift ports, exports and 3D check, docs, CHANGELOG, version bump

## Verification

- `node --test tests/*.test.mjs`
- `npm run lint`
- `npm run coverage` (100%)
- `npx playwright test --trace off`
- `openspec validate add-pattern-families`
- iOS CI

## Follow-up (user, mid-build)
- [ ] After all features: a UI/UX, performance and app-size pass (picker grouping for the new families, load budgets, shell size), then the thorough BMAD review.
- [ ] 10.8f Swift ports of the pants, bustier, stretch, kids and variation modules; until then `WEB_ONLY_FAMILIES` keeps them out of the native golden.
- [ ] 10.8e 3D drape for pants, bodysuits and kids' pieces (`no3d` until then).
