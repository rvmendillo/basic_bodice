---
title: 'Nobody in the 3D view without a base garment'
type: bugfix
ticket: '12-2-nobody-without-a-base-garment'
created: '2027-01-02'
status: in-progress
baseline_revision: 'b027b6c70818573f9380b2b1617dcbb872dbe33d'
route: 'oneshot'
route_source: 'pinned'
risk: 'high'
review: 'none'
review_source: 'pinned'
lenses_ran: []
review_loop_iteration: 0
context: ['openspec/changes/base-garment-in-3d/specs/fitting-3d/spec.md', 'openspec/specs/fitting-3d/spec.md', 'openspec/specs/childrens-wear/spec.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The 3D person wears only the garment that is draped: with a skirt the chest is bare, with a bodice everything below it. That holds for the children's bodies too, and for a person with somebody's own face.

**Approach:** Everyone wears a plain base garment under what is draped, a child the most closed one, and no skin is drawn under it. Whoever is not known gets the child's.

</frozen-after-approval>

## Code Map

- `js/avatar.js` -- `dressed`: the garment cut out of the shared mesh, and the skin that is left
- `js/drapeworker.js` -- `garment.wears`: woman, man or child
- `js/view3d.js` -- `show` draws both

## Implementation Notes

- Checked by numbers on all eight bodies before any picture of a child was made: no skin is drawn around the chest, the hips and where the legs part.
- The Studio render ends above the chest (85 mm lens at 0.55 of the height): left as it is.
- The native app is paused and has none yet: noted in the story and in the findings for the review.

## Verification

**Commands:**
- `node --test tests/drape.test.mjs tests/drape-styles.test.mjs` -- expected: all pass
- `E2E_PART=desktop node tests/e2e/run.mjs` -- expected: 0 failed
