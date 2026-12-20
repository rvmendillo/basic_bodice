# Story 8.4: Comic version of the notes ebook

Status: done (sealing pending)

## Story
As a student, I want the notes ebook as a comic, with a mentor (Tala, a pattern-maker) and a student talking me through each page, so the notes are easier to follow.

## Acceptance Criteria
1. The ebook has a "Book | Comic" toggle. Comic shows each page as panels: Tala and the student with speech bubbles (real text), and the page's drafting animation in a panel. One column in portrait, two in landscape.
2. The characters are original flat SVG (no existing comic's style), in 3 poses each, small and inline.
3. Dialogue comes from sealed `comic/<page id>.json` items (`[{who:'tala'|'student', text}]`). Without them, a fallback is built from the page text: the student asks the page title as a question, then Tala reads it sentence by sentence.
4. Play reads the bubbles in order, each in its character's voice (sealed `voice/comic/<id>-<n>.m4a`, AAC-LC 32 kbps mono); without voice items it plays nothing and says so.
5. `scripts/notes-comic.mjs` writes the dialogue by rule from the notes text (no invented content), voices it with two Piper voices (Tala: ljspeech, student: ryan) and seals it under the notes key. The passphrase is read only from the environment.
6. The new class pages (styles from 1.27–1.30) are added to the sealed notes.
7. VoiceOver, axe clean, offline, 100% coverage; tests use made-up notes only.
