# Story 6.2: Class-notes vault

Status: done

## Story
As the owner of the class notes, I want to read them (typed out) and see their photos in the app without publishing either,
so they stay private on a public repository and site.

## Acceptance Criteria
1. The typed-out notes (`text/markdown`) and the photos are stored only in `notes/notes.enc.json`, as text:
   - AES-256-GCM over one JSON bundle, so names, captions and the count are hidden;
   - the key comes from a passphrase (Argon2id, 64 MiB, 3 passes, random 16-byte salt; PBKDF2-SHA-256 until 1.9.2), with a random 12-byte IV;
   - binary values are base64.
2. A **Class notes** sheet (from the brand card and About) asks for the passphrase.
   - **Unlock** shows the typed notes first, in an open "Typed notes" section, then the photos with captions.
   - The notes are drawn from a markdown tree with `textContent` only, so any HTML in them stays text.
3. Errors:
   - a wrong passphrase or a damaged file shows "Wrong passphrase or damaged file" and decrypts nothing;
   - offline before the first load explains that internet is needed once;
   - a server error names its status: "Could not load the class notes (error 404)." 
4. The passphrase is never stored. Closing the sheet revokes the image URLs and clears the field.
5. The file is fetched only on Unlock (not precached).
6. The sheet is axe-clean in portrait and landscape.
7. `scripts/notes-vault.mjs` seals a folder of photos and `.md` notes with `NOTES_PASSPHRASE`, and `--open` writes a vault back out for re-keying. Plain folders are git-ignored.
8. Tests use their own vault with a test passphrase. The real passphrase is never in the repo, tests, CI or logs.

## Decision
The user asked first for no published photos, then for "encrypt and encode every data to text then retrieve it in app ... for example base64".
Base64 alone would not hide anything, so it is used only to write the encrypted bytes as text. See [decisions](../decisions.md).
