# Story 8.6: Every style in 3D

Status: in-progress

## Story
As a student, I want to see any style I choose on the 3D person, not only the basic blocks.

## Acceptance Criteria
1. Every style in `STYLES` (bodice, skirt, blazer, sleeve, collar families) drapes in the 3D view from its own pieces; the "not available yet" note is gone.
2. Pieces are sewn by their edge kinds (side, panel, shoulder, cb, front/cf, waist, armhole, neck); cut-2 pieces are mirrored, fold pieces are opened about the fold.
3. Skirts and circle skirts hang from the waist; bodices and blazers from the shoulders; sleeves are shown set into the basic bodice's armholes; collars are shown sewn to the basic bodice's neckline.
4. Draping stays off the page (worker) and within the current perf budget ×1.5; a style that cannot be draped shows a clear message, never a broken mesh.
5. Checks per style at Size 8: no NaN, sewn seams closed within 1 cm, the garment outside the body (median signed distance ≥ 0), seam lines drawn.
6. 100% lines and functions; BMAD adversarial and full code review.
