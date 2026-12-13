# Story 5.1: UI/UX polish

Status: in-progress

## Acceptance Criteria
1. Bodice | Skirt is a full-width segmented control under the Measure title; the "Garment / Draft" group is gone. Brand card subtitle and the Steps/Pattern nav titles name the garment.
2. Measure order: Profile, Body measurements, Options. Curves, curves note, Reset to Size 8 and the Measurement table sit in a collapsible "Advanced" section, closed by default, open state saved as a pref. Pattern footnote is one line.
3. Pattern: canvas height follows the viewport (about 70dvh portrait, fills under the nav in landscape). Fit button next to −/+; double-tap toggles Fit/100%. Fullscreen button opens the canvas over the whole screen with ‹ › stepper and Close; Esc closes; focus stays inside. Swipe left/right on the step caption steps.
4. Steps: sticky progress bar; Continue button jumps to the first unticked step; each step has "Done & next" (ticks and scrolls to the next); finished steps collapse to their title, tap to expand.
5. Export buttons show busy state and are disabled while exporting; status shows as a toast. Inputs select their text on focus. prefers-reduced-motion disables smooth scroll. Tap targets ≥ 44px. Works in light/dark, portrait/landscape, iPhone/iPad.
6. axe stays clean; bodice and skirt output unchanged.
