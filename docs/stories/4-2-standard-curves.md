# Story 4.2: Standard curve formulas with editable settings

Status: review

## Story
As a sewist, I want the armhole, neckline and hip curves drawn by a standard drafting rule,
with settings I can change, so the curves match what pattern books and pattern software do.

## Acceptance Criteria
1. Armhole passes a mark on a 45° line from the underarm corner (chest-point vertical meets the USL-marking level): back 1 2/8", front 1" by default. Corner square and diagonal shown as guides in step 20 (and R).
2. Armhole leaves square to the shoulder guide, arrives square to the USL guide, smooth (tangent-continuous) at the chest point and the 45° mark. Handles: 1/3 of each chord (Catmull-Rom standard), editable.
3. Neckline: quarter ellipse, handle 0.552 (Kolson 0.55 rule), editable. Hip curve: vertical for 0.45 of waist-hip depth, editable.
4. Settings per profile, in share links (only changed values), range-checked; "Use standard curves" resets.
5. Step 20 lists the 45° distances.

## Verification
Unit: armhole 45° tests, curve settings test. E2E: setting changes mark, out-of-range refused, reset.
