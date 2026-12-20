---
title: 'Bodice styles 2–5, blazer block and three-panel blazer, sleeves, collars'
type: feature
ticket: '8-3-bodice-blazer-sleeves-collars'
created: '2026-12-20'
status: draft
baseline_revision: ''
route: full
route_source: pinned
risk: high
review: ''
review_source: ''
lenses_ran: []
review_loop_iteration: 0
context: ['specs/006-bodice-blazer/spec.md', 'openspec/changes/add-bodice-blazer-sleeves-collars/proposal.md', 'docs/stories/8-3-bodice-blazer-sleeves-collars.md', 'specs/003-style-library/spec.md', 'specs/003-style-library/plan.md', 'openspec/specs/style-library/spec.md', 'openspec/specs/skirt-styles/spec.md', 'js/styles/index.js', 'js/styles/skirts.js', 'js/styles/ops.js', 'js/calc.js']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Traces:** Story 8.3 AC1–AC6; Spec Kit 003 FR-001..FR-006; OpenSpec style-library.

**Problem:** The notes' bodice styles, blazer, sleeves and collars are not drafted yet.

**Approach:**
- Add three families to the style library (Bodice styles, Blazer, Sleeve, Collar), using the same framework as the skirts.
- Bodice styles start from the bodice block (`compute`). The blazer is a new block. Sleeves and collars measure their base pattern.

Success signal: every new style drafts at Size 8 and at extreme sizes, passes the geometry checks and matches the notes' worked numbers.

## Boundaries & Constraints

**Always:**
- Follow the notes' steps, values and allowances (constitution III). Mark anything the notes leave open "Standard practice".
- 100% lines and functions coverage.
- Picker, steps, pattern, exports and checks work for each style.

**Never:**
- Do not change the bodice or skirt blocks' numbers.
- No 3D drape for these families (show "3D not available yet").
- Do not touch the face files (js/facefit.js, js/facestore.js, js/facetex.js) or `ios/`.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| AC2 | Blazer Size 8 | DEFAULTS | FNW 3, FNH 2 5/8, FSL 1 1/8, BNW 3 2/8, BNH 1 5/8, BSL 4, USL 7, BSS 8 6/8 from NCB, FSS 9 from CF | none |
| AC1 | Style 2 | Size 8 | shoulder dart opening (35 4/8 ÷ 2) ÷ 9 | none |
| AC3 | Sleeve | Size 8 bodice | armhole = sum of the drafted armhole curves; width ¾ (loose) or 7/10 (fitted); AAHD 5/6 of depth; elbow crown 2/3 AAHD, armbend ½ AAHD | none |
| AC4 | Collar raise | ½ neck 8 5/8 | 8 5/8 / 15 rounded to 5/8 | none |
| AC5 | Bad input | sleeve length below AAHD, cuff wider than width | the same style of error message as the blocks | shown under the form |

</frozen-after-approval>

## Code Map

- `js/styles/index.js` -- the registry (`STYLES`, `FAMILIES`, `draftStyle`, `layOut`). Add the families `blazer`, `sleeve` and `collar`. `draftStyle` currently builds the base with `computeSkirt`; generalise it to the style's block (bodice: `compute`, skirt: `computeSkirt`, blazer: the new `computeBlazer`, sleeve or collar: the base pattern measured).
- `js/styles/skirts.js` and `js/styles/ops.js` -- reuse `piece`, `step`, `fmtIn`, `edgeKinds`, `extractDarts`, `pivot`, `closeDart`, `splitAtX`, `clip`, `pathBetween`, `smooth`, `rotate`, `arc`.
- `js/calc.js` `compute` -- the bodice block. Its `pts` include FSP and BSP (shoulder tips), FC and BC (chest at armhole), the USL tops, BustPt, CFChest, CBChest, dart1 and the back dart. Armhole curves come from `js/draw.js` `pieceOutlines` (edge paths); measure them with `js/geometry.js` `exactLength`.
- `js/draw.js` -- `styleOps`/`styleOutlines` draw `c.pieces`; a bodice base needs `buildOps`' bodice branch plus `styleOps` (today `styleOps` is called only in the skirt branch: add it to the bodice branch as well).
- `js/app.js` -- the picker reads `FAMILIES`; fields come from `fieldsFor(garment)` plus `styleFields`. The blazer needs its own field list (it uses the bodice measurements plus the blazer length option). `state.garment` stays 'bodice' or 'skirt' for the base: map the blazer, sleeve and collar families to 'bodice'.
- `js/profiles.js` -- `STYLE_KEYS`: add sleeveLength, cuff, sleeveFit, buttonLevel and lapelWidth as needed.
- `tests/styles3.test.mjs` -- new.

## Tasks & Acceptance

**Execution:**
- [x] `js/styles/bodice.js` -- styles 2–5 from the bodice block (Pattern 2), with steps and allowances
- [x] `js/styles/blazer.js` -- `computeBlazer(m)` (table and steps 1–13, pieces back/front, construction notes as steps), and the three-panel blazer
- [x] `js/styles/sleeves.js` -- basic sleeve, blazer sleeve and tailored sleeve, measuring the base armhole
- [x] `js/styles/collars.js` -- neckline adjustment, stand, fall, trubenized, sports, shawl and notch collars
- [x] `js/styles/index.js`, `js/draw.js`, `js/app.js`, `js/profiles.js` -- families, base generalised, drawing for bodice bases, fields
- [x] `tests/styles3.test.mjs`, `tests/e2e/run.mjs` -- the matrix, geometry checks for every new style, the picker families
- [x] `docs/user-guide.md`, `CHANGELOG.md` (1.30.0; version in js/version.js, package.json, sw.js, e2e About), story and spec status -- docs

**Acceptance Criteria:**
- WHEN any new style is drafted at Size 8, it shall pass every geometry check with and without allowances.
- WHEN the picker opens, it shall show the Bodice, Skirt, Blazer, Sleeve and Collar families.

## Implementation Notes

Built as planned; every new style passes the geometry checks at Size 8, a small and a large size, with and without allowances. Deviations and readings of the notes (each marked "Standard practice" in the steps where the user sees it):

- **Blazer rounding:** FSL is 2/5 FNH rounded *up* to the eighth (2/5 × 2 5/8 = 1.05 → 1 1/8) and USL is rounded *down* (7.0625 → 7), to match the notes' worked numbers; the other values round to the nearest eighth as the bodice block does. Style 2's opening ½ Bust ÷ 9 is rounded to the eighth (35 4/8: 1.97 → 2).
- **Blazer darts below the waist:** the notes stop the darts at the waist; below it they follow the bodice block's Waist Dart Intake Chart (standard practice).
- **Blazer length:** a field (side of the neck to the knuckle), 26" when not measured (Size 8, standard practice). A length that does not reach the hip line hems at the hip line and the cutting step says so (no error).
- **Three-panel blazer:** F is kept at least 4/8 inside the side seam when the side front is narrow (small sizes), else the notes' 1 4/8. Side back and side front stay two pieces (sewn at the side seam), as the notes list them. A is clamped between the USL top and the back chest if 2" above the bust line misses the armhole.
- **Blazer block construction notes** (facing, lining, interfacing, length, shoulder pads) are steps; the facing line is drawn on the front; the 4/8 shoulder-pad raise is a note, not applied to the pieces.
- **Loose / fitted** are two sleeve cards (fields are measurements in inches), not a sleeveFit field; `sleeveFit` is therefore not in STYLE_KEYS. Sleeve length 22 4/8 and cuff 10 are the starting values (standard practice). Hem allowance: 4/8 (cuff) on the basic sleeve, 1 2/8 (vent) on the blazer and tailored sleeves. Armhole depth is measured vertically.
- **Tailored sleeve:** the top sleeve runs 6/8 past the elbow and armbend lines on the crown; the under sleeve's top is the folded (traced) underarm, 6/8 inside them. The 1" vent extension is a note.
- **Collars:** collar allowances 2/8 on every edge except the CB fold (the notes give none). The fall has no placket. The sports collar is stand + fall (2 6/8) high. Shawl CF extension 1".
- **Tailored notch collar, steps 12–21:** 12a/12b extend the lapel's top edge (and its copy) 1 2/8 past Y, so B is on the roll line between them; the "difference" of step 17 is read as the 3/8 ease; E is where the 12b neckline arc meets that arc (or along 12b–D if they miss); F is 2 6/8 square from E; the collar's front end is the lapel width from 12b. Top button: a field "below the CF neck", 13 4/8 (the Size 8 blazer waist) to begin.
- **Shared code:** `draftStyle` builds bodice styles on `compute` (Pattern 2) and blazer-based ones on `computeBlazer`; `styleOutlines`, `checkPattern`, `cadPieces` and `dxfPieces` add the waist band only for skirt styles; the bodice block's grainlines and gap guide use the hip line instead of `c.bottom` (unchanged for the block). `seamCheck` now compares at 6 decimals (Clipper's default 2 left a 0.07 sq in sliver along a long slanted hem at the widest allowance).
- Exported for reuse: `flatten`, `neckCurve`, `hipCurve` (draw.js), `armholeMark` (calc.js); new tagged-outline helpers in ops.js.

## Plan Change Log

## Review Triage Log

Adversarial lens (`lens-adversarial.md`) on the diff, by the implementer; fixed and the gate re-run:
1. `computeBlazer` ignored the profile's curve settings and took any seam value: now `cleanCurves(opt.curves)` and `SEAMS`, as the bodice block. Fixed.
2. `withVertex` silently snapped a point that is not on the outline to the nearest vertex (a wrong cut, no error): now throws. Fixed, tested.
3. `armholeAtY` could return null and crash the three-panel blazer with a TypeError: now a worded error. Fixed, tested.
4. Skirt-only waist band assumed in `styleOutlines`, `checkPattern`, `cadPieces`, `dxfPieces` and the picker thumbnails: bodice-based styles lost their last piece. Fixed; `dxf.js` uses `styleNames`.
5. Block grainlines and gap guide used `c.bottom`, which a style lowers: the arrows ran through the style pieces. Fixed (hip line).
6. Blazer length default 26 made large sizes fail with an error: now hems at the hip line and says so. Fixed.
7. Narrow side front (small sizes) crossed itself in the three-panel blazer: F kept 4/8 inside the side seam. Fixed (standard practice, noted).
8. Sleeve crown dipped at the centre (Catmull–Rom through collinear top marks): the crown is now a level-arriving curve to each 6/8 mark. Fixed.
9. Tailored top sleeve had V notches at the crowns (mirrored crown): the top sleeve now runs 6/8 past the lines along the crown. Fixed.
10. `seamCheck` reported a 0.07 sq in sliver on a long slanted hem at the widest allowance (Clipper difference at 2 decimals): compared at 6 decimals. Fixed.
11. e2e asserted the cuff message without the inch mark. Fixed.
12. Not fixed (by design, noted): style 2's dart legs differ by ~1/32" (the notes put the tip on the line to the right leg); the 3D view shows the bodice block for these families.

### Review pass 2 (bmad-code-review lenses: blind-hunter, edge-case-hunter, verification-gap, intent-alignment; constitution)

13. Regression: block bodice (patterns 1 and 2, seam 0 and 4/8), skirt block and every skirt style compared op-for-op (ops, outlines, checks; 6 decimals) between HEAD and the change: identical. The `seamCheck` precision, the skirt-only waist band and the `CBH.y` grainline/gap/label changes do not move existing output.
14. Tailored sleeve read `m.cuff ?? 10` while the block used `CUFF`: one source now (`s.cuff`). Fixed.
15. Blazer length field (label and default 26) repeated as literals in sleeves.js and collars.js: both reuse `BLAZER_FIELDS`. Fixed.
16. `shoulderGuide` duplicated in blazer.js and bodice.js: blazer imports bodice's. Fixed.
17. Edge cases checked: all 17 new styles at Size 8, ×0.85, ×1.2 and a +10" bust case, seam 0 and 4/8: every geometry check passes, buildOps and DXF export. Sleeve length/cuff/elbow, button level errors are worded. Lapel width ≤ 0 is blocked by the measurement field validation (MIN_IN), not re-checked in the draft.
18. Not fixed (noted): piece winding differs between sideOf halves (SB, CF, Side back, Front are clockwise); `offsetOutline` and the checks are winding-independent, so no output effect. The basic sleeve's crown starts at the 3/8 curve guide, leaving a 3/8 level run at each side seam (literal reading of notes step 3–4). The notch collar's circle-meet fallback (lines 130–137 of collars.js) is not reached at the tested sizes (branch coverage only).
19. Intent: style 2–5 dart moves, blazer steps 1–13 and three-panel points A–H, sleeve crowns/notches, collar raise/stand/fall/trubenized/sports, shawl A/B/C/D/x/E/F and notch X/Y/Z/12a/12b/B/C/D/E/F traced against the Design Notes: match (standard-practice readings are labelled in the steps). `npm run check` exit 0, 100% lines and functions.

## Design Notes

The notes' rules (transcribed from the class photos), to follow exactly:

**Style 2, bodice with shoulder bust dart** (base: basic bodice):
- Bust dart opening = ½ Bust ÷ 9.
- 1 Mark halfway of the front shoulder length.
- 2 Connect it to the bust point with a straight line; 1" up from the bust point along it is the dart tip.
- 3 Opening: mark left from halfway of the shoulder length; connect the opening to the tip.
- 4 Dart location: halfway of the opening, connected to the tip.
- 5 Close the shoulder dart temporarily toward CF and re-draft:
  - FSL from FNH, square left;
  - shoulder length: square down from FNH until it touches the re-drafted FSL;
  - front chest: ½ front chest from CF-Chest.
- 6 Open the dart; re-curve the armhole through USL, front chest and shoulder.

**Style 3, side bust dart** (base: style 2):
- 1 Connect the shoulder dart opening to the bust point.
- 2 Side dart opening: mark down 1 2/8 along USL from the bust line; connect to the bust point.
- 3 Close the shoulder dart to the bust point permanently.
- 4 Cut from the 1 2/8 mark to the bust point; add paper.
- 5 Fold the side dart upward and cut the excess along USL.
- 6 Side dart location: halfway of the opening, connected to the bust point.
- 7 Dart finishing: mark 1" from the bust point along the location; re-draft the legs.

**Style 4, princess from the shoulder** (base: style 2 with 1 front waist dart):
- 1 Panel seam: extend the dart location to the hem.
- 2 Cut the panel seam from the hem to the shoulder, removing the waist and shoulder darts.
- 3 Label CF, SF, SB, CB.
- Allowances: neck 2/8, shoulder 4/8, armhole 4/8, side 4/8, panel 4/8, CB 6/8, hem 1 2/8 (fold the hem before cutting the side seams).

**Style 5, princess from the armhole** (base: style 2 with 1 front waist dart):
- Front:
  - 1 Extend the front dart location to the hem.
  - 2 Close the shoulder dart permanently. Connect the shoulder dart tip to the front chest at the armhole by a straight line; at its halfway, square up 2/8.
  - 3 Curve the armhole seam through the front chest at the armhole, the 2/8 mark and the dart tip.
  - 4 Cut the curved panel seam, remove the waist dart, cut down to the hem. Label CF and SF.
- Back:
  - 1 Extend the back dart location to the hem.
  - 2 Connect both dart openings along the bust line to the back chest at the armhole with a straight line.
  - 3 At halfway, square left 1/8.
  - 4 Curve through the back chest at the armhole, the 1/8 mark and the dart opening.
  - 5 Cut, remove the waist dart, cut down. Label SB and CB.
- Allowances as style 4.

**Basic blazer block** (bigger allowances; any style lines; darts optional):
- Table: bust/waist/hip +3, then ½ and ¼:
  - Front bust = ¼ + 2/8, back bust = ¼ − 2/8; same for the waist.
  - Hip: front = ¼ − 2/8, back = ¼ + 2/8.
  - Size 8: bust 9 7/8 / 9 3/8; waist 8 / 7 4/8; hip 9 7/8 / 10 3/8.
- Other measures: FWL +4/8, BWL +4/8, neckline +4/8, bust distance +4/8, bust point +2/8, shoulder length +2/8, front chest +1, back chest +1; waist-hip level as measured.
- 1 Lower left square: vertical waist-hip level, horizontal ½ hip (with ease). Label CB, CF, Hip, Waist. Mark the front hip and the back hip.
- 2 NCB: in 4/8 from CB-Waist, curve to CB-Hip.
- 3 BSS = back waist + 1 2/8 (dart opening) from NCB; connect to the side hip by curve. Back dart: halfway NCB–BSS, opening 1 2/8 (5/8 each side), depth 5 6/8.
- 4 FSS = front waist + 1 (dart opening) from CF-Waist; connect to the side hip by curve. Front dart: location ½ bust distance from CF-Waist, opening 1 (4/8 each side), depth 4 4/8.
- 5 Front:
  - FWL up from CF-Waist.
  - FNW = ½ neckline ÷ 3 + 3/8, square left from FWL; mark in 3/8 for the curve guide.
  - FNH = ½ neckline ÷ 3, square up; curve the neckline.
  - FSL = 2/5 FNH: square up from FNW along FNH, then square left indefinitely.
  - Shoulder length from FNH down to FSL; mark down 3/8 perpendicular to the shoulder length.
- 6 Bust point: square up the front dart location until the shoulder length; from the shoulder along it, square down the bust point length; square left and right = bust line. Front bust from CF-Bust.
- 7 Back:
  - BWL up from CB-Waist.
  - BNW = FNW + 2/8, square right from BWL; mark right 3/8.
  - BNH = BNW ÷ 2, square up; curve the neckline.
- 8 Chest level: halfway between BWL and the bust line, square to CF. Front chest = ½ front chest from CF-Chest; back chest = ½ back chest from CB-Chest.
- 9 BSL = BNW + 6/8: square up from ½ back chest, then square right. Shoulder length from BNH to BSL; mark down 3/8 perpendicular.
- 10 Darts:
  - Front: 1" down from the bust point, connect to the opening.
  - Back: from halfway of the back shoulder length to the back dart location; along it, 1" down from the chest line, connect to the opening. Connect NCB and CB-Chest.
- 11 Back bust from CB-Bust, skipping the back dart and CB.
- 12 USL = (FWL + BWL) ÷ 4: square up from FSS through the front bust, then square in 3/8 perpendicular to the USL. Same for BSS.
- 13 Connect the shoulder length, chest and USL by curve (armhole).
- Blazer construction (steps):
  - CF facing: halfway of the front shoulder to the bust point.
  - Lining: the other panels; add a vent or folded pleat.
  - Fusible interfacing (haircloth).
  - Blazer length: side of the neck to the knuckle.
  - Shoulder pads: +4/8 at the shoulder tip.

**Classic three-panel blazer** (base: blazer block):
- FSG: vertical from the front chest at the armhole down to the hip. BSG: the same at the back.
- Back panel:
  - From the bust line at BSG, square up 2", then square right to the armhole = A.
  - Waist at BSG, 6/8 toward CB = B.
  - Hip at BSG, 4/8 toward CB = C.
  - Curve A–B and B–C; erase the back dart.
- Side back:
  - Waist at BSG, 4/8 toward the side seam = D.
  - Curve A–D and D–C.
- Side front:
  - At the bust line, divide FSG–side seam into 3; the first mark from FSG = E.
  - Waist at FSG, 1 4/8 toward the side seam = F.
  - At the hip line, divide FSG–side seam into 4; the first mark = G.
  - Curve E (up to the armhole) to F, and F to G.
- Front panel:
  - Waist at FSG, 2/8 toward the side seam = H.
  - Curve E (up to the armhole) to H, and H to G.
- Allowances: neckline 2/8, shoulder 4/8, side/panel 4/8, armhole 3/8, CB 6/8, CF 6/8 (zipper) or 4/8 (open front), hem 1 2/8.

**Basic sleeve block** (and the basic blazer sleeve, the same with the blazer armhole; allowances armhole 3/8, side 4/8, hem 1 2/8 with vent or 4/8 ribbed/cuff):
- I Total armhole from the pattern: front A (shoulder tip–chest) + front B (chest–USL) + back A + back B.
- II Pattern armhole depth: the midpoint of the two shoulder tips to the midpoint of the two USLs.
- III Loose width = ¾ armhole; fitted = 7/10 armhole; AAHD = 5/6 of the pattern armhole depth.
- 1 Lower left square: vertical sleeve length, horizontal sleeve width. Divide into 4 vertically: side seam, elbow line, centre line, armbend line, side seam.
- 2 AAHD down from the top of the centre line; square left and right.
- 3 Curve guide: mark in 3/8 from both side seams along AAHD.
- 4 Elbow crown = 2/3 AAHD up from AAHD along the elbow line; connect to the 3/8 mark straight; at halfway, square down 3/8; curve through the three points.
- 5 Armbend crown = ½ AAHD the same way, but square down 6/8.
- 6 Centre crown: mark out 6/8 on both sides of the top of the centre line; connect to the crowns by curve.
- 7 Cuff: half the cuff each side of the centre at the hem; connect to AAHD at the side seams straight.
- 8 Notches:
  - Front: front B + 2/8 from the side seam toward the armbend crown.
  - Back: back B + 2/8 toward the elbow crown.
  - Centre: front A + B + 2/8 from the front, back A + B + 2/8 from the back; mark halfway.

**Tailored sleeve** (base: basic blazer sleeve; cut the whole sleeve but leave 2" at the hem):
- 1 Fold the elbow and armbend lines so the side seams touch the centre; trace the crown.
- 2 Open; mark the topmost 6/8 on both sides of the armbend and elbow crowns.
- 3 Elbow level: standard 11" down from the top of the centre line; square left and right.
- 4 Tilt: from the elbow line at the hem, mark 1 4/8 toward the centre = A; connect A to the elbow level on the elbow line = B.
- 5 Cuff: standard 10" (blazer). Square right ½ cuff (5") perpendicular to the slanted line from A = C; square out at least 1" from A and C.
- 6 New armbend line: at the elbow level, 4/8 toward the centre = D; connect D–C.
- 7 Mark out 6/8 on both sides of A, B, C and D.
- 8 Connect the 6/8 marks A–B and C–D straight, and B and D to the topmost 6/8 marks at the crown by curve. The result is the top sleeve and the under sleeve.

**Collar**:
- Adjust the neckline: 4/8 down from CF-neck, reshape. Measure CF neck + CB neck = ½ neck.
- Collar raise = ½ neck ÷ 15; stand 1 2/8; fall = stand + 2/8 = 1 4/8.
- I **Stand:**
  - Square: vertical stand, horizontal ½ neckline. CB on the left (on the fold), CF on the right; the shoulder line divides them.
  - 2/8 down at the upper and lower left (CB). At the lower right (CF), mark up the raise.
  - Curve the lower 2/8, the shoulder line and the raise.
  - Square up 1 2/8 from the raise, perpendicular to the curve.
  - Curve the upper 2/8, the shoulder line and the stand top.
  - Placket: extend CF by 6/8.
- II **Fall:** as the stand with the fall height 1 4/8; cut, slash the shoulder line upward and spread at least 2/8; allowances on all sides except CB.
- III **Trubenized** (base: fall):
  - Lower right = X; from X square right 4/8 and down 6/8.
  - Tip: front = topmost CF collar through the 4/8 mark, extended; bottom = the slashed shoulder line through the 6/8 mark, extended.
  - It is paired with a stand.
- IV **Sports** (stand-alone):
  - Square: vertical collar, horizontal ½ neckline.
  - Divide CB-neck–shoulder in 2 and square up; cut; slash the dividing and shoulder lines downward and spread at least 2/8.
  - Upper right = X; from X square right 4/8 and up 6/8.
  - Tip: the lower CF collar through 4/8 to the tip; the slashed shoulder line through 6/8 to the tip.
- **Shawl collar** (base: blazer):
  - CF extension: 6/8 or 1" (3" double-breasted). Extend the shoulder from shoulder-neck.
  - Shoulder-neck, right 1 2/8 = A (stand); A, right 1 4/8 = B (fall).
  - Break point: the topmost button on CF (e.g. the waist level); 3/8 up, square right to the extension = C.
  - Measure the CB neckline.
  - Roll line A–C, extended at A by the back neckline = D.
  - Tilt: square left 4/8 from D, perpendicular to the roll line = x; connect x–A.
  - From x, square left 1 2/8 = E; connect E to shoulder-neck.
  - From x, square right 1 4/8 = F.
  - Curve F, B, C.
- **Tailored notch collar** (base: blazer; CB upper part traced to the CF shoulder):
  - 1 CF extension.
  - 2 Topmost button.
  - 3 Break point X: 3/8 up from the button, square to the extension.
  - 4 Extend FSL toward CF. From FNH, square down the shoulder length (5") until it touches it = A.
  - 5 Square down CB.
  - 6 Stand 1 2/8 from CB-neckline to A.
  - 7 Fall 1 4/8.
  - 8 Ease 3/8.
  - 9 Roll line X to the stand at A.
  - 10 Lapel:
    - Topmost lapel point 1" down from where the roll line meets the neckline = Y.
    - Lapel width: 1 4/8 down from Y, square left 2 4/8 perpendicular to the roll line = Z.
    - Z–X straight or a shallow curve; Y–Z straight.
    - The notched collar runs from the collar edge at the shoulder to the lapel width (not to Z).
  - 11 Copy the lapel across the roll line.
  - 12 Extend both topmost lapel points by 1 2/8, following the slant: 12a (left; connect to shoulder-neck, the lapel extension) and 12b.
  - 13 12a–12b meets the roll line at B.
  - 14 New neckline: CB-neck to 12a.
  - 15 From B, extend the roll line by the new neckline = C.
  - 16 From C, square right 1 2/8 = D.
  - 17 Tilt: collar edge length − old CB neckline = difference.
  - 18 Arc from D with that radius, toward the right.
  - 19 From 12b, square up the new neckline length until the arc = E.
  - 20 Arc from E, radius stand + fall (2 6/8), toward the left.
  - 21 From the collar edge at the shoulder seam, square up the collar edge length + 2/8 until arc E = F.
  - 22 Connect E–F.
  - Pattern correction: slash and spread the back neck by 2/8 if the curve is not smooth (a note).

## Verification

**Commands:**
- `node --test tests/styles3.test.mjs` -- expected: pass
- `npm run check` -- expected: exit 0, 100%
