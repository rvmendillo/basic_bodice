## 1. Build
- [x] 1.1 FaceStore keeps the matched values; PersonModel and Customize › Face use them; older faces open
- [x] 1.2 bakeViews leaves out what a view cannot see; PointSnap; the 1 cm limit
- [x] 1.3 The worn skin kept between changes; LZ4 with zlib still read
- [x] 1.4 Tests for each
- [x] 1.5 The photo is chosen on the sheet, and a photo that cannot be opened says why; a UI test chooses real photos

## 2. Review and release
- [x] 2.1 bmad-review, then bmad-code-review; their patches
- [x] 2.2 User guide, CHANGELOG (Native 1.4.1), decisions; native 1.4.1 (build 6); CI green; `openspec validate --all --strict`

## Workflow follow-up
- Archive with `openspec-archive-change fix-native-matched-face` once green and `add-native-face-scan` is archived.
