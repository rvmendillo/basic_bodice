# Basic Bodice Block — iOS PWA

Drafts the Basic Bodice Block from the class notes (steps 1–20 and "How to remove the second front dart").
It shows every calculation and draws the pattern to scale.

- **Measurements**: type inches as `35 4/8`, `35.5`, `35,5` or `35½`. Values are rounded to 1/8" (or 1/16") the way the notes do.
- **Steps**: every step with its formula, the numbers put in, and the result. Tick steps off as you draft; tap *Show on pattern* to see that step drawn.
- **Pattern**: back in blue, front in red, guides dashed. Step through the draft with ‹ › (or ← → on a keyboard); the current step is drawn in orange. Pinch or use − + to zoom.
- **Export**: PNG (150 dpi), SVG (sized in inches), one PDF page scaled to fit, full-size 1:1 tiled PDF pages (cover page with assembly map and 1" test square, alignment marks on every edge), a PDF of all steps, or everything in one PDF. *Copy calculations* puts all steps on the clipboard as text.

Run: serve the folder over HTTPS (for example with GitHub Pages). On iPhone, open it in Safari and tap Share → Add to Home Screen. It works offline after the first visit.

Develop: `npm install`, then `npm run check` (lint, unit tests, browser tests with accessibility checks). `npm run brand` regenerates icons and splash screens from the logo. Planning docs (BMAD): `docs/`.
