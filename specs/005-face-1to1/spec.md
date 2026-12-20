# Feature Specification: 1:1 face match and face geometry check

**Feature Branch**: `claude/elegant-hypatia-p824w3` | **Created**: 2026-12-20 | **Status**: In progress | **Story**: 7.3

## User Scenarios
1. **1:1 (P1).** After matching, every face point of the 3D face sits where the photo has it.
2. **Proof (P1).** The checker shows the face geometry checks, each ✓ or ✗.

## Requirements
- FR-001 Exact RBF warp of the head through the 468 face points (front view), depth kept.
- FR-002 Texture baked on the exact shape.
- FR-003 Offsets stored encrypted with the face texture; removed by Delete face.
- FR-004 Face geometry checks: landmark error, flipped triangles, outline crossing, smoothness, unchanged neck.

## Success Criteria
- SC-001 Worst face-point error under 0.1 mm on a rendered test face.
- SC-002 Every face geometry check passes on the test face.
