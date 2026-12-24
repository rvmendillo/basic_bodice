# Deferred work
- source_plan: `_bmad-output/plan-9-2-native-notes.md`
  summary: Native app: after Face ID is re-enrolled the key stops opening; the failure message should say to register this app again.
  evidence: `.biometryCurrentSet` invalidates the Secure Enclave key on re-enrolment; NotesStore shows the generic Face ID message.

## Deferred from: code review of plan-9-8-native-hyperreal-face (2026-12-24)
- Side views have no occlusion test in `bakeViews`: look at a scanned face from the side on a device for the nose's colour on the far cheek.
- The scan's 6 mm line-up limit against the 3 to 5 mm that perspective alone gives: check on a device that the report says "the texture from 3 views".
- Time on a device: a slider's release with a 2048-pixel face worn, and "Use this face" (16 MB compressed on the main thread).
