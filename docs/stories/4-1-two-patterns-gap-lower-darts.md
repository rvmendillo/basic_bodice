# Story 4.1: Two patterns, darts below the waist, 3" front/back gap

Status: done

## Story
As a sewist, I want Pattern 1 (two front darts, large bust) and Pattern 2 (one front dart, normal bust),
both with darts extending below the waistline and a 3" gap between front and back,
so the pieces do not overlap for a large bust and belly.

## Acceptance Criteria
1. Measure view offers Pattern 1 / Pattern 2; Pattern 2 is the default; choice is saved per profile and in share links.
2. Every waist dart extends below the waist: back 5", front 3 4/8" (standard; the notes give no length), same opening as at the waist, tip on the dart centre line, at least 1" above the hip line.
3. The whole front piece is moved 3" right of the back; side hips are exactly 3" apart; drafting values in the steps are unchanged.
4. Steps 21 (darts below waist) and 22 (separate front and back) appear in steps, pattern view and all exports.
5. Export file names carry `pattern1` / `pattern2`.

## Verification
- Unit: `patterns 1 and 2, 3" gap, darts below the waist` (tests/calc.test.mjs).
- E2E: pattern switch, gap, dart count (tests/e2e/run.mjs). 32 unit, 85 e2e pass.
