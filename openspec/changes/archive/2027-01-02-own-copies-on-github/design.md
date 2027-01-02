# Design

## Context
Automatic backups (1.36.0) keep the last ten states of the profiles on the device, under a key from the app lock's Face ID secret. The Studio syncs through `studio-data` when it is shared, with keys of its own.

## Goals / Non-Goals
**Goals:** a lost or cleared phone costs at most ten minutes of work; nobody but the person can read a copy, or see whose it is; little is sent.
**Non-Goals:** sharing between people or devices (1.58.0); hiding that copies exist, how large they are and when the last one was made; a proof against someone with the token who puts back an older copy.

## Decisions
- **The key** is HKDF-SHA-256 of the passkey's second PRF secret with a label of its own, and cannot be read out of the browser. It is the same on every device with the same synced passkey, so a new phone finds and opens the copies without anything to type. Rejected: a passphrase (the copy would wait for it every time).
- **Packs.** Everything is a thing under a key (`p:` a profile, `r:` a record as it is sealed, `l:` a log entry, `k:` which profile is which client) with a mark that changes when it does. A copy puts the changed things in one new file and lists the files that make it; the later file counts. The last files that are not much larger than what is new join it, so there are few files and a thing is sent again only a few times in its life. Files are packed with gzip, at most 3 MB before that, and photos are apart from what changes often. Rejected: one file (everything is sent every time); a file for each record (thousands of files, and their number says how many records there are).
- **The list** (`index`, encrypted) has the newest copy and seven days, each with its files, the settings, the Studio's keys and what the app shows of it. The commit has no parents and the branch is moved by force, so old files are in no history; GitHub clears them away in its own time.
- **Cut short,** a copy goes on from the files that are there. When the branch is not where this device left it, everything is sent again.
- **The owner's way back** is a key pair of the copies' own that the Studio's keys file knows, as for a backup file. It lies inside the encrypted list.
- **Restoring** merges: a record field by field by its clock, a profile the newer of both, nothing deleted. A client's profile that the new phone made from the Studio takes what the copy's has. Two that were both worked on stay both, for the same client.
- **The ten automatic backups on the device** keep the profiles only. The Studio's records on the same device never lose an earlier state (the log, Bring it back), so a second copy of them beside the first one would protect nothing.

## Risks / Trade-offs
- The repository is public: anyone can download the encrypted files and keep them for ever. Only the passkey opens them. Whoever loses the passkey loses the copies.
- Copies of people who use the same phone with the same Face ID open with that Face ID.
- An iPhone may stop a copy when the app is left. It goes on at the next opening.

## Migration Plan
Ships with 1.56.0. Nothing is sent before the person has read the notice. Turned off, nothing more is sent, and **Delete my copies** takes away what is there.
