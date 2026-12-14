# Class notes: step map

The app drafts from the class notes for the **Basic Bodice Block**, the **Basic Skirt Block** and the **Waist Band**, all Size 8. It also uses a few pages of a pattern-making book.

The notes are private:
- Their full typed-out text (with the handwritten answers) and the photos are kept only inside the app's locked **Class notes**, encrypted. See the [user guide](user-guide.md#class-notes-locked).
- Nothing here copies them.

This page maps each step the app shows to the code that draws it:
- Bodice steps: [`js/calc.js`](../js/calc.js), written here as `bodice:<step>`.
- Skirt and waist band steps: [`js/skirt.js`](../js/skirt.js), written here as `skirt:<step>`.

[`tests/docs.test.mjs`](../tests/docs.test.mjs) fails if this page names a step the app does not have, leaves one out, or gives a title that differs from the app's.

## Bodice

| Step | Title in the app | From |
|---|---|---|
| `bodice:1` | Waist-Hip Level | class notes |
| `bodice:2` | New Center Back | class notes |
| `bodice:3` | Back Side Seam | class notes; the back dart is drafted here too |
| `bodice:4` | Front Side Seam | class notes |
| `bodice:4a` | Draft 1st Front Dart | class notes |
| `bodice:4b` | Draft 2nd Front Dart | class notes |
| `bodice:5` | Front Waist Length | class notes |
| `bodice:6` | Front Neckline Width (FNW) | class notes |
| `bodice:7` | Front Neckline Height (FNH) | class notes |
| `bodice:8` | Front Shoulder Level (FSL) | class notes |
| `bodice:9` | Shoulder Length (Front) | class notes |
| `bodice:10` | Bust Point | class notes |
| `bodice:11` | Back Waist Length | class notes |
| `bodice:12` | Back Neckline Width (BNW) | class notes |
| `bodice:13` | Back Neckline Height (BNH) | class notes |
| `bodice:14` | Chest Level | class notes |
| `bodice:15` | Back Shoulder Level (BSL) | class notes |
| `bodice:16` | Shoulder Length (Back) | class notes |
| `bodice:17` | Back Bodice and Waist Darts Finishing | class notes |
| `bodice:18` | Bust Level | class notes |
| `bodice:19` | Underarm Side Length (USL) | class notes |
| `bodice:20` | Armhole | class notes, with the standard 45° armhole guide |
| `bodice:R` | How to Remove the Second Front Dart | class notes; Pattern 2 only |
| `bodice:21` | Darts Below the Waistline | the book's Waist Dart Intake Chart and lay-out, with the user's corrections |
| `bodice:22` | Separate Front and Back | added at the user's request: a 3" gap |
| `bodice:C` | Cutting Layout | added: seam allowance, grainlines, cut counts |

## Skirt and waist band

| Step | Title in the app | From |
|---|---|---|
| `skirt:1` | Square | class notes |
| `skirt:2` | Hip Line | class notes |
| `skirt:3` | Side Seam | class notes |
| `skirt:4` | New Center Back | class notes |
| `skirt:5` | Back Side Seam (BSS) | class notes |
| `skirt:6` | Back Dart | class notes |
| `skirt:7` | Front Side Seam (FSS) | class notes |
| `skirt:8` | Front Darts | class notes |
| `skirt:9` | Front Side Seam | class notes (transfer of values) |
| `skirt:10` | Back Center Back | class notes (transfer of values) |
| `skirt:11` | Front Waist Curve | class notes |
| `skirt:12` | Back Waist Curve | class notes |
| `skirt:WB1` | Waist Band Length | class notes |
| `skirt:WB2` | Waist Band Width | class notes |
| `skirt:WB3` | Waist Band Lines and Notches | class notes |
| `skirt:C` | Cutting Layout | added: seam allowance, grainlines, cut counts |

## Sources

- Class handouts: "Basic Bodice Block", "Basic Skirt Block" and "Waist Band", with the Size 8 measurements.
- Book: Richard Papa and Mary Andaya-Roque, Ed.D., *Modern Techniques in Dressmaking*, second edition. Used for "Hip to Waist Ratio", the Waist Dart Intake Chart, and the waist dart lay-out.
- What the app added or changed, and why: [decisions](decisions.md).
