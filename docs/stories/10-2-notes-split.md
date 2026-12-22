# Story 10.2: The notes in separate encrypted files

Status: done

## Story
As the owner, I want approving a device to change only a small file, and the voices and comic to download only when used.

## Acceptance Criteria
1. Vault v4: `notes/users.enc.json` (ways in wrapping the master key, a key check, the parts list) and one file per part (notes, voice, comic) sealed with HKDF(master, part name), the part name as AES-GCM additional data.
2. Every way in that opened v3 opens v4 (same master key); v3 files still open.
3. The app fetches the users file and the notes part at unlock; the voice and comic parts when first used.
4. The sealing scripts write v4 (`scripts/notes-files.mjs`, `notes-split.mjs` migration); an approval rewrites only the users file.
5. The missing class-note photos are sealed; the notes are organised by topic with a contents list.
