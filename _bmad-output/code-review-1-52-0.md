# BMAD code review: 1.50 to 1.52

Scope: the diff `6ec7170..HEAD` of `js/`, `css/`, `index.html`, `sw.js` and `scripts/avatar-age.py` (25 files, +1312/−147). Review mode: no plan, thorough, inline. The earlier adversarial and edge-case pass on the Studio is in `review-1-50-0.md`.

Lenses run: Blind Hunter, Edge Case Hunter, Verification Gap (each checked against the constitution and the OpenSpec changes).

## Findings and outcome

| # | Lens | Location | Finding | Outcome |
|---|---|---|---|---|
| 1 | edge-case | `js/studio.js` `renderProgress` | The newest studio-branch run may belong to an earlier render. A new request then shows that old run's "failed" or "finishing". | **Fixed:** a run older than the request shows "Waiting for a GitHub runner". Tested. |
| 2 | edge-case | `js/studio/devices-ui.js` (people on this phone) | An owner stepping down, while another owner exists, kept the owner's tabs and money key until the app reloaded. | **Fixed:** your own role applies at once (keys reopened, Today redrawn). Tested. |
| 3 | blind | `js/studio/devices-ui.js` | Roles were changed on the copy read at sign-in. A change made in another tab was overwritten. | **Fixed:** roles are read fresh before each change. |
| 4 | blind | `js/studio/ui.js` `boot` | The Studio kept the first person's role and keys after another person signed in. | **Fixed in 1.52.0:** the Studio reopens for each person. Tested. |
| 5 | verification-gap | `js/ebook.js` `styleChapters` | The book's generated pages had no unit check of their shape. They are only reached in the browser. | **Kept:** the e2e test checks the chapters and pages. Coverage is 100%. |
| 6 | blind | `js/pdf.js` `drawText` (serif) | Centred Times-Bold text is measured with Helvetica widths, so headings can sit a point or two off centre. | **Kept:** cosmetic. A Times width table would add size for no visible gain. |
| 7 | blind | `js/pdf.js` `pdfStr` | The bullet placeholder `{{BULLET}}` in user text would print as a bullet. | **Kept:** harmless. |
| 8 | edge-case | `js/avatar.js` `morph({ kid })` | A child's body ignores the measurement weights and the matched face. | **Kept, by design:** a child is the standard body for its size. Story 10.8 says so, and the CHANGELOG does too. |
| 9 | verification-gap | `js/app.js` `ctx.draft` | Drafting from the Studio carries only the bust, waist and hip. | **Kept, documented:** the other Studio measurements are not drafting fields. The user guide says the rest use the Size 8 values. |

Claims checked against the code: none falsified after the fixes above.
