# Story 12.2: Nobody in the 3D view without a base garment

Status: in-progress (1.57.0)
Parent: epic 12; found on 2 January 2027 while comparing the drapes of two versions

## Story
As someone who shows a client or a family a garment in 3D, I want the person to wear something plain under it, so that what is not sewn yet is never a bare body, and never a child's.

## Today (1.56.0)
- The 3D person wears only the garment that is draped. With a skirt the chest is bare, with a bodice everything below it.
- This is so for the children's bodies of the Kids styles too (since 1.53), and for a person who has somebody's face from Match my face.
- The Studio render shows the head and the shoulders, and ends above the chest.

## Acceptance Criteria
1. Everyone in the 3D view wears a plain base garment under what is draped: in every style, on every body, in every view.
2. A child's covers the most: a top without sleeves, closed to the neck, and shorts to the middle of the thigh, in one piece.
3. A woman's is in one piece without straps, so that a low neckline stays free; a man's is shorts.
4. Under it no skin is drawn at all. Who wears it is not known: then it is the children's.
5. It covers the same places on every body, whatever the measurements.
6. The cloth lies over it as before. The pattern and the drape do not change.

## Dev Notes
- `js/avatar.js` `dressed`: all bodies share one mesh, so the edge is worked out once on the woman's own shape. The triangles are cut along it.
- `js/drapeworker.js` says who `wears` it; `js/view3d.js` draws it a millimetre off the skin. The cloth keeps 6 mm.
- The native app draws the person with the same files and has no base garment. It is paused; this is to be done before its next release.
- The walkthrough videos in `store/video` show the 3D view of 1.53. They are taken out, and made again with the final layout.
