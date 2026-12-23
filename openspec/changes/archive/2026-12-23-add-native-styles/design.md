# Design

## Context
- The native app (story 9.1) drafted only the two blocks. The user chose a full Swift port of the style library over running the web's JavaScript in JavaScriptCore.
- There is no Swift toolchain in the container, so CI `ios` (macos-26-intel) compiles and tests.

## Goals / Non-Goals

**Goals:**
- Every style of the web app in Swift, equal to the web engine to 1e-9: pieces, steps, allowances, outlines, DXF.
- The app can pick, measure, draw and export styles.

**Non-Goals:**
- Layouts (cutting, grading) and 3D: N3 and N4.

## Decisions
- **Line-for-line ports** of `js/styles/*.js`, keeping the operation order:
  - stable sorts with an index tie-break;
  - `jsSign`; ±Infinity for an empty min/max;
  - `exactLength` with bezier-js's 24-point Legendre-Gauss and FreeSewing's `Path.length` order.
- **Golden files** from the web engine (`scripts/ios-golden.mjs`): every style at sizes 8 and 16, with and without seam allowance, own fields and errors; outlines for seamed cases; one DXF per family. CI checks they are current.
- **Model:** `Garment.blazer` and `Block.blazer` (the blazer's arms, edges and eased measurements); a style's own measurements go in `Measurements.extra` (optional, so old profiles open).
- **App:** `Measure › Style` replaces the Bodice | Skirt switch (as the web did in 1.33.1); `BlockDrawing` draws a style's pieces; exports use the same drawing and DXF.
- **UI tests** take screenshots per style in both orientations and check the landscape layout from frames (the simulator's landscape captures are rotated). One test per style, retried, with timeouts, because of unstable simulators on the Intel runners.

## Risks / Trade-offs
- About 1,600 lines are ported by hand; the goldens catch any difference.
- CI time grows because of the UI tests (about 25 minutes).
