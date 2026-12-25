# Deferred work
- source_plan: `_bmad-output/plan-9-2-native-notes.md`
  summary: Native app: after Face ID is re-enrolled the key stops opening; the failure message should say to register this app again.
  evidence: `.biometryCurrentSet` invalidates the Secure Enclave key on re-enrolment; NotesStore shows the generic Face ID message.

## Deferred from: code review of plan-9-8-native-hyperreal-face (2026-12-24)
Built in story 9.9 (native 1.4.1); what is left is a look on a Face ID iPhone (that story's device checklist): no nose colour on the far cheek, "the texture from 3 views" in the report, and how long a slider's release and "Use this face" take.
