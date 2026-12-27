# BMAD review: 1.49.0 / native 1.9.0 (diff 6074caa..e94cad3)

Content: code diff (4,948 lines, generated catalog and goldens excluded). Lenses: adversarial and edge-case-hunter, as asked. Run inline.

## Adversarial

| # | Location | Problem | Fix | If shipped |
|---|---|---|---|---|
| A1 | `js/studio.js` fetchRender | A failed render (`{"error":…}`) throws before the result is deleted and before the pending render is dropped | Delete the error result, drop the pending render, say why | The sheet says "already on its way" forever; new renders are blocked |
| A2 | `js/studioui.js` check/send | A pending render never expires. The job deletes unfetched results after a day, so a later check finds nothing | Keep `at`; after 26 h say it expired, drop it, and allow a new send. Add a Cancel button | The user is stuck with no way to send again |
| A3 | `js/studio.js` fetchRender | The DELETE of a fetched render is not checked | Check `ok`; on failure say the render is still on GitHub | The docs and the UI say "deleted" when it was not |
| A4 | `js/studio.js` studioKey | No pinning: whoever can write `studio.pub` gets the next photos sealed to their key | Keep the key's fingerprint on this device at set-up or first use; refuse a changed key unless set up again here | Photos go to a swapped key without notice |
| A5 | `js/studio.js` submitRender | The request travels base64 inside base64 (url64 sealed JSON, then btoa) through the contents API. 22 photos at 2048 px can reach 20–30 MB | Redraw at most 1600 px at quality 0.85; cap the request (e.g. 15 MB) with a clear message; send base64 once | A large request fails at GitHub with only a status number |
| A6 | `.github/workflows/ci.yml`, `codeql.yml` | Both run on every push to the `studio` branch (only `gh-pages` is ignored) | Add `studio` to `branches-ignore` in both | Each render request also runs the full CI and CodeQL on a stale copy |
| A7 | `.github/workflows/studio.yml` | Runner `pip install` on Ubuntu 24.04 can stop on "externally-managed-environment"; `cryptography` lands in a different Python than bpy | Install uv with pipx, then put bpy and cryptography in one uv venv; run `job.py` with it | The first real render fails at setup |
| A8 | `scripts/studio/*` | The job and the renderer never run in CI | A `workflow_dispatch` test mode that renders the avatar's test face (`fit.mjs --test`, `--quick`) with no secret and no upload | A bpy or ffmpeg change breaks renders unseen |
| A9 | `js/styles/pants.js` jumpsuit | The jumpsuit bodice drops the basic bodice's waist darts | Keep the block's darts (`dartVs`), as `drapestyle` bodyPieces does | The bodice does not fit at the waist |
| A10 | `js/styles/pants.js` jumpsuit | "2 between bodice and pants waist" is read as the bodice extended 2 below the waist, which is not confirmed in the notes | Ask the user; say so in the step text meanwhile | The joining line may sit wrong |
| A11 | `js/studioui.js` asJpeg | iPhone HEIC photos can fail in `createImageBitmap(file)` | Catch it and say "this photo could not be read (HEIC?): choose JPEG or set Camera › Formats › Most Compatible" | The send fails with a raw browser error |
| A12 | `js/offline.js` autoDownload | No guard when `caches` is missing (private mode, an insecure origin) | Return null when `!cachesApi` | Crash at idle |
| A13 | Studio metadata | Request and result ids, times and sizes are public on the branch | Document it in `docs/security.md` | Readers think nothing is visible |

## Edge-case hunter

```json
[
 {"location":"js/studio.js:fetchRender","trigger_condition":"error result present: throws, never deleted, pending never dropped","guard_snippet":"if (text.startsWith('{\"error\"')) { await del(); throw … } and drop() in check()'s catch for that case","potential_consequence":"Studio permanently blocked for this device"},
 {"location":"js/studio.js:fetchRender","trigger_condition":"DELETE response not checked","guard_snippet":"await ok(await call(repo, …, { method: 'DELETE', … }), 'deleting the render')","potential_consequence":"Render stays on GitHub while the UI says deleted"},
 {"location":"js/studioui.js:check","trigger_condition":"pending older than the job's one-day cleanup","guard_snippet":"if (Date.now() - p.at > 26 * 36e5) { await drop(); say('expired…'); }","potential_consequence":"Endless 'being made' and no new send"},
 {"location":"js/offline.js:autoDownload","trigger_condition":"cachesApi undefined","guard_snippet":"if (!cachesApi) return null;","potential_consequence":"TypeError at idle on browsers without Cache Storage"},
 {"location":"js/studioui.js:asJpeg","trigger_condition":"undecodable image (HEIC, corrupt)","guard_snippet":"try { bm = await createImageBitmap(file) } catch { throw new Error('This photo could not be read…') }","potential_consequence":"Raw DOMException shown"},
 {"location":"scripts/studio/job.py:main","trigger_condition":"git push of results races with the app deleting a result","guard_snippet":"the retry loop already rebases; also catch a rebase conflict and skip","potential_consequence":"Job step fails; requests rerendered next run"}
]
```

Claims checked: "both are deleted from GitHub when done" is falsified by A3 (the delete is not checked) and by A1 (an error result is never deleted). Confidence: high.

## Triage
Fix now: A1, A2, A3, A4, A5, A6, A7, A9, A11, A12, A13 and the edge-case items above.
A8: add the test mode (no secret, no upload).
A10: ask the user, and mark the step text.

## bmad-code-review, chunk 1: Studio (js/studio*.js, scripts/studio, workflows; 757 diff lines)
Lenses run inline: blind hunter, edge-case hunter, verification gap, intent alignment. A1–A13 above stand. New:

| # | Lens | Location | Problem | Fix |
|---|---|---|---|---|
| B1 | blind | `studio.yml` Tools | `npm ci` runs package install scripts in a job that then holds `STUDIO_KEY` and a write token | `npm ci --ignore-scripts` |
| B2 | blind | `job.py` one() | `STUDIO_KEY` is inherited by `node fit.mjs`, Chromium and Blender | Pass the subprocesses an environment without `STUDIO_KEY` |
| B3 | verification gap | `job.py` main | No test runs the loop: open → sealed result → request deleted; bad request → error result | A test with stand-in fit and render commands (`FIT`, `BLENDER`) |
| B4 | verification gap | `studioui.js` | Expiry, cancel and the error-result path are untested | e2e steps |
| B5 | intent | general | Intent: opt-in, sealed, deleted when done. The tests checked sealing, not the deletion when a render fails | Covered by A1, A3, B3 |

Triage: fix A1–A8, A11–A13, B1–B4.

### Chunk 1: status
Fixed, each with a test that failed first:
- A1: a failed render is deleted from GitHub and forgotten here (unit and e2e).
- A2: a render not fetched within a day expires; "Forget the render on its way" (e2e).
- A3: the delete is checked; the sheet says when GitHub kept the render (unit).
- A4: the studio key is pinned at set-up or first use; a swapped `studio.pub` is refused before anything is asked (unit and e2e).
- A5: photos at most 1600 px, quality 0.85; 15 MB per request (e2e).
- A6: `studio` is in `branches-ignore` for CI and CodeQL.
- A7: one uv venv holds bpy and cryptography; uv comes from pipx.
- A8: `workflow_dispatch` test mode renders the avatar's own face quickly, with no secret and nothing committed.
- A11: an unreadable (HEIC) photo gets a clear message (e2e).
- A12: `caches` guard (unit).
- A13: the metadata note in `docs/security.md`.
- B1: `npm ci --ignore-scripts`.
- B2: `STUDIO_KEY` is removed from the fit and render environment (unit: the stand-in sees no secret).
- B3: `tests/studio-job.test.mjs` runs the job loop.
- B4: covered by the e2e steps above.

## bmad-code-review, chunk 2: drafting (js/styles, Swift Styles, drape; 953 diff lines)
| # | Lens | Location | Problem | Fix |
|---|---|---|---|---|
| C1 | edge case | `js/calc.js` fieldsFor, Measure (web and native) | The jumpsuit drafts from bodice measurements, but a pants style shows only the skirt fields | `bodice: true` on the style; Measure shows every field (web `fieldsFor(g, both)`, Swift `fieldsFor(_:both:)`); unit test |
| A9 | blind | `pants.js` jumpsuit | The bodice lost the block's waist darts | Darts kept (only those above the join); test; Swift parity; drape checked |
| A10 | intent | jumpsuit | "2 between bodice and pants waist" is a reading of the notes | Asked the user |
| C2 | blind | `drapestyle.js` | A sleeve is recognised by its id containing "sleeve" | Kept: every sleeve id follows this; noted |

## bmad-code-review, chunk 3: face, offline, app (408 diff lines)
| # | Lens | Location | Problem | Fix |
|---|---|---|---|---|
| D1 | edge case | `app.js` bindAutoDownload | Safari has no `requestIdleCallback`; the `setTimeout` fallback got `{ timeout }` as its delay, so it ran at once during start-up | Always `setTimeout(…, 4000)`: one path, everywhere |
| D2 | blind | `app.js` #seg-look | Quick taps can resolve out of order (Photo, then Neutral) | Kept: the last tap re-renders on its own resolve; low impact |
| D3 | verification gap | expression fit | Covered by `facefit.test.mjs` (smile vs neutral) and the e2e smooth-warp check | No finding |
