---
title: 'Smaller voices: Opus 16 kbps'
type: feature
ticket: '8-8-opus-voices'
created: '2026-12-21'
status: draft
route: oneshot
risk: medium
context: ['docs/stories/8-8-opus-voices.md', 'openspec/changes/add-opus-voices/specs/class-notes/spec.md', '.specify/memory/constitution.md', 'scripts/notes-book.mjs', 'scripts/notes-comic.mjs', 'js/ebook.js']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent
Traces: Story 8.8 AC1–AC5. Shrink the sealed voices to Opus 16 kbps mono in MP4. Re-encode the existing vault's audio with a script; do not regenerate it.

## Boundaries & Constraints
**Always:**
- The passphrase comes only from the environment.
- Plain audio exists only in a temporary folder, removed in `finally`.
- 100% lines and functions.

**Never:**
- Run any script against `notes/notes.enc.json`. The orchestrator runs it.
- Touch the drape, styles, face or comic layout.

</frozen-after-approval>

## Code Map
- New `scripts/voice-encode.mjs`, exporting `encodeVoice(inFile, outFile)`. It runs `ffmpeg -y -loglevel error -i in -ac 1 -codec:a libopus -b:a 16k -application voip -movflags +faststart out.m4a`, and exports the args as `VOICE_ARGS` so they can be tested. Use it in `notes-book.mjs` and `notes-comic.mjs`.
- New `scripts/notes-reencode.mjs`: `openVault` with the env passphrase. For each item whose type starts with `audio/`, write the decoded bytes to the temp dir, run `encodeVoice`, and replace the data, keeping the name, caption and type `audio/mp4`. Then `changeVault` and an atomic write. Print counts and the new size only.
- `js/ebook.js`: update the `VOICE_TYPE` comment. Add `VOICE_CODEC = 'audio/mp4; codecs="opus"'`.
- `js/app.js`: the book play (~1533) and comic play (~1579) paths check `canPlayType(VOICE_CODEC)` first. When it is empty, show the AC4 message in the existing status element.
- Tests: unit tests for `VOICE_ARGS` and the message helper; an e2e check that stubs `HTMLMediaElement.prototype.canPlayType` to return '' and expects the message.
- `tests/offline.test.mjs` `OFFLINE_MB`, the size text in `index.html`, and the user guide: compute the new total after the orchestrator re-encodes, or make the test derive the size from the files instead of a constant if that is the existing pattern. Leave a TODO for the orchestrator only if a fixed number is required.

## Verification
- `npm run check`: exit 0, 100%. The offline size test may only fail before the re-encode.

## Deviations (implementation)
- `VOICE_ARGS` adds `-f mp4` before the output: ffmpeg picks the `ipod` muxer for `.m4a`, which has no Opus tag and fails. Tested on a made-up vault in the scratchpad: Opus, 1 channel, ~16 kbps, names/captions kept, temp folder removed also on the failure path.
- The unsupported check lives in `playVoice()` (both book and comic go through it); it stops the voice, shows a toast, and in comic mode also writes the message to `#comic-status` (book mode has no status element).
- Helper `voiceUnsupported(canPlayType)` and `VOICE_UNSUPPORTED` in `js/ebook.js` (unit-tested); e2e stubs `canPlayType` once.
- `OFFLINE_MB` is a fixed number checked against the real files: left with a TODO for the orchestrator (set after re-encode; update `about N MB` in index.html and the user guide).
- Re-running `notes-reencode.mjs` re-encodes already-Opus voices again (a second lossy pass): run it once.

## Review Triage Log
Lenses: blind-hunter, edge-case-hunter, verification-gap, intent-alignment; constitution (passphrase from env only, plain audio only in temp, removed on error).

| # | Finding | Lens | Verdict | Action |
|---|---------|------|---------|--------|
| 1 | `notes-reencode.mjs`: passphrase from env only, never printed; plain audio only in `mkdtemp` dir, `rmSync` in `finally`; vault written only after every voice encodes (atomic `.tmp` + rename). | constitution | pass | none |
| 2 | Re-running `notes-reencode.mjs` adds a second lossy pass. | edge-case | accepted | documented in the script header usage and Deviations; run once |
| 3 | `playVoice()` unsupported path calls `stopBook()`, dropping the book page's `src`; the next Play shows the same message again. | edge-case | accepted | no harm: the device still cannot play it |
| 4 | Stale docs said voices are AAC 32 kbps (openspec/specs/app-size, docs/decisions.md, specs/007, js/vault.js comment) and the user guide said the notes file is about 4.7 MB. | intent-alignment | fixed | updated to Opus 16 kbps mono MP4, 32 MB; old CHANGELOG entries kept |
| 5 | No CHANGELOG entry for 8.8; no user-guide mention of the iOS 17 need. | verification-gap | fixed | CHANGELOG 1.32.0 bullet; user-guide line with the message |
| 6 | `encodeVoice` (ffmpeg spawn) is not run by unit tests; only `VOICE_ARGS` is. | verification-gap | accepted | ffmpeg not in CI; args are tested exactly; manual scratch-vault run recorded in Deviations; coverage gate stays 100% |
| 7 | `OFFLINE_MB` TODO resolved: 92, matching index.html and the user guide; notes file 31,979,808 bytes (AC5 "about 25 MB" target missed, 32 MB). | intent-alignment | noted | the 16 kbps choice was the user's; flag to orchestrator |
