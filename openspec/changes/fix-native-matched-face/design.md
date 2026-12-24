# Design

## Context
- `bakeViews` takes each texel from the view that faces it most squarely, with no test of what stands in front.
- The 1:1 offsets are added on top of the slider values the fit found, so zeroing the sliders moves the face off its photo.

## Goals / Non-Goals

**Goals:**
- The four findings closed, each with a test.

**Non-Goals:**
- A new scan flow, or more than three views.

## Decisions
- **Hidden parts:** a depth buffer per view, at most 720 cells on its long side. A point more than 6 mm behind the nearest surface takes nothing: under the depth of a nose's side, over the steps of the buffer.
- **Snapping** (`PointSnap`): Gaussian-weighted moves of the face points a view sees squarely (cosine over 0.35), reach 5% of the face's width, in six passes. It fades out away from the face.
- **The 1 cm limit** instead of 6 mm: a perspective camera at 25 to 50 cm puts the flat 1:1 head 2.4 to 4.8 mm off on average (worked out on the avatar's face points); snapping takes up what is left.
- **Kept values:** a third sealed file, `<id>-weights.bin`, with its own name authenticated. No file means a face from 1.4.0 or older.
- **The worn skin:** one image, keyed by the face's number and the skin's colour. A face deleted meanwhile is not kept.

## Risks / Trade-offs
- The real camera's lens and light can only be checked on a Face ID iPhone (the story's device checklist).
- One more 2048-pixel image (16 MB) in memory while a face is worn.
