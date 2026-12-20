# Feature Specification: Native iOS app

**Feature Branch**: `claude/elegant-hypatia-p824w3` | **Created**: 2026-12-20 | **Status**: In progress | **Story**: 9.1

## User Scenarios
1. **Draft natively (P1).** I enter measurements in a SwiftUI form; the bodice or skirt block is drafted on the phone.
2. **Follow the steps (P1).** Each step shows its calculations in the notes' fractions.
3. **See the pattern (P1).** The pattern is drawn to scale; I step through it and zoom.
4. **Export (P1).** PDF (fit or tiled 1:1), PNG, DXF-AAMA through the share sheet; print.

## Requirements
- FR-001 Swift drafting engine (BodiceKit) equal to the web engine on golden files.
- FR-002 Fractions formatting and parsing equal to the web app.
- FR-003 Profiles stored on the device with complete file protection.
- FR-004 CI builds, tests and produces an unsigned IPA.

## Success Criteria
- SC-001 Golden match to 1e-9" for every point and step value, five sizes, bodice and skirt.
- SC-002 Unit tests pass on CI; IPA artifact produced.
