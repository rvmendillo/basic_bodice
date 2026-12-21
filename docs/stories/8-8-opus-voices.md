# Story 8.8: Smaller voices (Opus 16 kbps)

Status: in-progress

## Story
As a user, I want the voiced notes to download fast and take little space, with speech still clear.

## Acceptance Criteria
1. Book and comic voices are Opus in MP4, mono, 16 kbps, speech-tuned (`-application voip`); the sealed type stays `audio/mp4` (already allowed), names unchanged.
2. `scripts/notes-reencode.mjs` re-encodes every audio item already in the vault to that format without re-running Piper (passphrase from env only; plain audio only in a temp folder, removed after, also on error).
3. `notes-book.mjs` and `notes-comic.mjs` encode new voices the same way (one shared helper).
4. When the browser cannot play Opus in MP4 (`canPlayType('audio/mp4; codecs="opus"')` is empty), Play says "This device can't play the voice (needs iOS 17 or later)." instead of failing silently.
5. Notes file under about 25 MB; offline budget and the stated download size updated to the measured total; 100% coverage.
