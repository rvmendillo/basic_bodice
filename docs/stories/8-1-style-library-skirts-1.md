# Story 8.1: A style library with a picker, and the first skirt styles

Status: done

## Story
As a student drafting from the class notes, I want to pick any style the notes teach (not just the bodice and the
basic skirt) and get its pattern from my measurements, so I can practise every style with the same app.

## Acceptance Criteria
1. **Style picker.** Measure › Style opens a sheet: Bodice and Skirt families, search, and a card per style with a
   drawing of its pieces drafted from the current measurements, its name and where it comes from ("From the class
   notes" or "Standard practice"). Keyboard and VoiceOver usable; portrait and landscape.
2. **Skirt styles from the notes:** skirt with 1 front dart (remove the second front dart), semi, medium and full
   A-line, pencil, yoke, panel, godet and wrap. Each follows the notes' steps and sewing allowances; each starts from
   its block, so the block's steps come first and the style's after.
3. **Pieces:** every piece is a closed outline with darts as inner lines; sewing allowances per edge from the notes
   (no allowance on a fold); cut counts; the waist band kept.
4. **Everything follows the style:** steps, the pattern, the stepper, PNG, PDF, DXF-AAMA (one block per piece), the
   geometry checks and the Full CAD check. The 3D view shows the block and says the style is not draped yet.
5. **Kept per profile** and in share links (`s=`).
6. Labels on the pattern get a third ring of positions for crowded corners.
7. Unit tests check the notes' numbers (FSS in 4/8, dart 1" × 4 4/8, medium back 6", flare 3" to Hip1 3 4/8, pencil
   6/8 and 4/8, yoke 3 4/8, godet radius = length − 8 4/8); e2e for the picker; `npm run check` at 100%.

## Decision
"implement these features and add to notes" (all styles drafted); "ui needs to handle lots of skirt types".
