# Story 10.10: The designer's layout, and one switch between the two

Status: in-progress

## Story
As a fashion designer, I want a layout for designing rather than sewing for clients: a lookbook of styles drafted from the measurements, variations seen on the person, a spec sheet and sizes graded from one block. As anyone, I want one switch between the dressmaker's layout and the designer's.

The user asked: "you can also optimize the ui for dressmaker and fashion designer view". Answers: "One switch, two layouts (Recommended)"; tools "Designer: lookbook & variations" and "Designer: spec sheet & grading" (the dressmaker's two shipped in 1.39.0).

## Acceptance Criteria
1. One switch, **Dressmaker | Designer**, at the top of the first tabs of each layout (Clients and Measure, Styles). It is kept in the settings, and the tab bar follows it. Dressmaker: Clients, Measure, Draft, Cut (1.39.0). Designer: Styles (the pattern inside), 3D, Spec (the measurements inside), Export. A first start keeps the dressmaker's layout.
2. **Styles (lookbook):** each style of the chosen family is shown with its drawing and where it comes from (the class notes, or standard practice). Tapping one makes it the current style. **Compare** puts up to three side by side, with their pieces and the fabric each needs.
3. **3D (variations):** the style, its length (for skirts and dresses) and the fabric colour can be changed, then seen on the person made from the measurements (and the face, if matched). Nothing is uploaded.
4. **Spec sheet:**
   - the measurements and a base size;
   - the flat of the current style;
   - the points of measure with their values, in eighths, and the pieces with the fabric they need;
   - a table of the sizes graded from the base (2–18). The grade rules are the designer's own: a common misses' grade by default, editable per measurement, and kept. The class notes draft one size and give no grade rules.
   - Each graded size is drafted again from its own measurements by the notes' steps, never scaled.
5. **Export:** the spec sheet as a PDF (its tables, then the pattern). Any graded size can be drafted as its own profile from its own measurements, then exported like any other (PDF, PNG, DXF-AAMA). The materials and notions are kept with the profile.
6. Portrait and landscape (the compact landscape tab bar), axe-clean, 44 px targets; 100% lines and functions; the shell within its budget.

## Tasks
- [ ] `js/grading.js`: SIZES, DEFAULT_RULES, cleanRules, grade (draft in the scratchpad `designer/`)
- [ ] `index.html`, `css/styles.css`: the switch, Styles, 3D, Spec, the designer's tab bar
- [ ] `js/app.js`: layout switch (prefs), renderLookbook, compare, 3D variations, renderSpec, grading table, exports
- [ ] `js/profiles.js`: prefs.layout and prefs.grade kept and cleaned
- [ ] Tests (unit grading, browser for each tab, both orientations), docs, 1.40.0
