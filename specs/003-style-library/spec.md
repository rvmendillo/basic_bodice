# Feature Specification: Style library

**Feature Branch**: `claude/elegant-hypatia-p824w3` | **Created**: 2026-12-20 | **Status**: In progress (1.27: framework and skirts I) | **Stories**: 8.1–8.3

## User Scenarios
1. **Pick a style (P1).** From Measure › Style, I choose a family and a style; the app drafts it from my measurements.
2. **Find a style (P1).** I search by name; the list narrows; an empty result says so.
3. **Follow it (P1).** The steps show the block, then the style's own steps; the pattern shows its pieces.
4. **Cut it (P1).** Exports and checks cover the style's pieces with the notes' allowances.

## Requirements
- FR-001 Styles start from their block and use pattern operations (close a dart, slash and spread, split, taper, flare, true the hem).
- FR-002 Each style carries its steps and its sewing allowances from the notes; folds get none.
- FR-003 Darts left open are inner lines, not part of the cutting outline.
- FR-004 Parts the notes do not spell out use standard practice and are marked.
- FR-005 A style is stored per profile and in share links.
- FR-006 The picker shows live drawings, families, search; accessible in portrait and landscape.

## Success Criteria
- SC-001 Every style passes every geometry check with and without allowances.
- SC-002 The notes' worked numbers match to 1e-6".
