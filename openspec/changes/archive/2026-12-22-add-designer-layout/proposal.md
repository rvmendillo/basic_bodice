## Why
Story 10.10 (docs/stories/10-10-designer-layout.md). The user asked: "you can also optimize the ui for dressmaker and fashion designer view". The answers were "One switch, two layouts (Recommended)", plus the designer's tools "lookbook & variations" and "spec sheet & grading". The dressmaker's layout shipped in 1.39.0.

## What Changes
- One switch, Dressmaker | Designer, kept in the settings. The tab bar follows it.
- The designer's tabs:
  - Styles: the lookbook, and a comparison of up to three styles.
  - 3D: the style, its length and the fabric colour, seen on the person.
  - Spec: the measurements, a base size, the flat, the points of measure, the pieces and fabric, the materials, and the grading table with editable rules. Any size can be drafted as its own profile, and the spec sheet exports as a PDF.
  - Export.
- `js/grading.js`: the sizes graded from one block. The rules are the designer's own, because the notes give none. Each size is drafted again by the notes' steps, never scaled.

## Constitution check
- I: nothing of the notes is shown or published. The grading rules are not from the notes, and the app says so.
- II: `js/grading.js` and the new screens are tested to 100%.
- III: every graded size is drafted by the notes' own steps from its own measurements. The base size's values are unchanged.
- IV: portrait and landscape (the lookbook's columns follow the orientation), 44 px targets, axe-clean, and offline (no new network use).
- V: the materials text is kept in the profile as plain text, capped at 2,000 characters, and rendered as text only.
- VI: the 3D tab uses the face already matched on the device; nothing is uploaded.

## Impact
- `js/grading.js` (new), `js/app.js`, `js/profiles.js`, `index.html`, `css/styles.css`, tests, docs.
