## 1. Build
- [x] 1.1 `Clients.swift` and its goldens
- [x] 1.2 `Library`, `ProfileStore`: migration, locked, damaged
- [x] 1.3 `DraftModel`: switch, add, copy, share, delete and Undo, Reset to Size 8; 1 to 120 inches
- [x] 1.4 `ClientsView`, `ClientDetailView`, `SharedView`, `AdvancedView`
- [x] 1.5 A face per client; faces of deleted clients removed
- [x] 1.6 A UI test: a new client, a fitting, Advanced, in portrait and landscape

## 2. Review and release
- [x] 2.1 bmad-review, then bmad-code-review; their patches
- [ ] 2.2 User guide, CHANGELOG (Native 1.5.0), decisions; native 1.5.0 (build 7); CI green; `openspec validate --all --strict`

## Workflow follow-up
- Archive with `openspec-archive-change add-native-clients` once green and `fix-native-matched-face` is archived.
