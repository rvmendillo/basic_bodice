# Deferred work
- source_plan: `_bmad-output/plan-9-2-native-notes.md`
  summary: Native app: after Face ID is re-enrolled the key stops opening; the failure message should say to register this app again.
  evidence: `.biometryCurrentSet` invalidates the Secure Enclave key on re-enrolment; NotesStore shows the generic Face ID message.
