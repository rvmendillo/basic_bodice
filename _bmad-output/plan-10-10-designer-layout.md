---
title: 'The designer''s layout and one Dressmaker | Designer switch'
type: feature
ticket: '10-10-designer-layout'
created: '2026-12-22'
status: built
baseline_revision: '65a24fb2de762b8155d2cee98aa71fec1deb52ea'
route: full
route_source: auto
risk: medium
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
context: ['docs/stories/10-10-designer-layout.md', 'openspec/changes/add-designer-layout/proposal.md', '.specify/memory/constitution.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Traces:** Story 10.10 AC1–AC6; OpenSpec add-designer-layout (layout: One switch, two layouts; Lookbook and comparison; Variations on the person; Spec sheet and grading).

**Problem:** The app has the dressmaker's layout (1.39.0) but nothing shaped for a designer. The user picked "One switch, two layouts" and the designer's "lookbook & variations" and "spec sheet & grading".

**Approach:** One switch, kept in prefs, shows one of two tab bars. The designer's tabs:
- Styles: lookbook and compare.
- 3D: style, length and fabric colour on the person.
- Spec: points of measure, pieces and fabric, materials, grading by the designer's own rules, a size drafted as a profile, and the spec PDF.
- Export.

Success signal: a designer switches, compares styles, grades a size and exports the spec sheet without the dressmaker's tabs.

## Boundaries & Constraints

**Always:**
- Graded sizes are drafted by the notes' steps from their own measurements, never scaled.
- The grade rules are labelled as the designer's own (the notes give none).
- The default stays the dressmaker's layout.
- Portrait and landscape; 44 px targets; axe-clean; 100% lines and functions; the shell within its budget.

**Never:**
- A grade rule presented as from the class notes.
- Uploading anything from the 3D tab.
- Changing the dressmaker's tabs.
- A multi-size DXF (not asked).
- The walkthrough (story #46, next).

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| AC1 | Switch | tap Designer, reload | Styles, 3D, Spec, Export; opens Styles; kept | tapping the layout shown changes nothing |
| AC2 | Compare | tick 3, then a 4th | 3 columns with pieces and fabric | 4th refused with a hint |
| AC3 | Length | slider +4 | the style is redrafted at the new length | a bodice block hides the slider |
| AC4 | Grade | base 8, bust rule 2 | size 10 bust = base + 2 | an unreadable rule goes back to its default |
| AC5 | Draft size 12 | Draft it | a new profile with the size 12 measurements, drafted | disabled with no draft |
| AC5 | Spec PDF | tap | a PDF with tables, grading, materials, the pattern | disabled with no draft |

</frozen-after-approval>

## Code Map

- `js/grading.js` (new, from the scratchpad draft) -- SIZES, DEFAULT_RULES, cleanRules, grade, baseSize; `tests/grading.test.mjs`.
- `index.html` -- `.seg-mode` switch (Clients, Measure, Styles); `#view-styles`, `#view-design3d`, `#view-spec`; tabs with `data-layout`; `#measure-back`.
- `css/styles.css` -- `.mode-row`, `.lookbook` (two columns, four in landscape), `.compare`, `.swatch`, `.spec-*`.
- `js/app.js`:
  - VIEWS gains `styles`, `3d` and `spec`; `showView` renders each.
  - `applyLayout` and `setLayout`, with FIRST as the start view.
  - `renderLookbook`, `renderCompare`, `draftOf`; `renderDesign3D` and `bindDesign3D` (reusing `saveLook`, `currentLook`, `open3D`).
  - `renderSpec`, `specPdf` (`patternOps`, `textPages`, `fitPage`) and `bindSpec` (`addProfile`, `applyProfile`).
  - The start view comes from `viewFromHash`, else FIRST.designer.
- `js/profiles.js` -- `prefs.layout`, `prefs.gradeRules` (cleanRules), `profile.spec.materials` (2,000 characters).

## Tasks & Acceptance

**Execution:**
- [x] `js/grading.js`, `tests/grading.test.mjs` -- grading and its edges -- AC4
- [x] `index.html`, `css/styles.css` -- switch, three screens, tab bar -- AC1–AC5
- [x] `js/app.js` -- layout, lookbook, 3D, spec, start view -- AC1–AC5
- [x] `js/profiles.js` (+ its tests) -- layout, rules and materials kept and cleaned -- AC1, AC4, AC5
- [x] `tests/e2e/run.mjs` -- the designer's block (both orientations, axe, targets) -- AC6
- [x] docs (user guide, decisions, CHANGELOG), 1.40.0 in 4 places + e2e

**Acceptance Criteria:**
- WHEN the app starts with no layout kept, the system shall show the dressmaker's tabs.

## Implementation Notes

The subagents are unavailable until Dec 25, so the work is implemented directly in this session from the drafts (written at 1.39.0 and re-applied cleanly to 1.39.2). `ops` (a local alias) became `patternOps()` in specPdf. The spec buttons are disabled with no draft. The designer's layout opens on Styles.

- Shell budget: with the designer's code the shell reached 321 KB of 320 KB gzipped. `js/publish.js` (1.39.2) now loads on first use and is kept offline with the notes package; `js/app.js` reads whether a token is kept straight from storage (`TOKEN_KEY`, held equal by a unit test).
- The Quick lens ran in this session (subagents unavailable), by inspection against this plan, CLAUDE.md and the diff.

## Review Triage Log

### Pass 1 (quick, in-session): high 1, medium 3, low 1
| Verdict | Route | Finding | Evidence / action |
|---|---|---|---|
| high | patch | Spec sheet (PDF) would throw: `ops` was a local alias in the export code. | Lint `no-undef`. Now `patternOps()`; the e2e saves the PDF. |
| medium | patch | Spec PDF and Draft it threw with no draft (a measurement it cannot use). | `cuttingList(null)`. Both are disabled with no draft; e2e added. |
| medium | patch | The designer's layout did not open on Styles after a reload. | The start view took only the hash. Now FIRST.designer; e2e checks it after a reload. |
| medium | patch | The shell went over its budget (321 of 320 KB). | budgets test. `js/publish.js` now loads on first use (notes package). |
| low | patch | Every Compare box was named "Compare" for screen readers. | Each is now named after its style; e2e added. |

## Verification

**Commands:**
- `node --test tests/grading.test.mjs tests/profiles.test.mjs` -- expected: pass
- `npm run check` -- expected: exit 0, 100% lines and functions
- `npm run e2e:pages`; `node --test tests/perf/budgets.test.mjs tests/docs.test.mjs` -- expected: pass
