# Story 11.8: One passkey for every backup

Status: in-progress (1.57.0)
Parent: story 11.0 (G3, G5), after story 11.6

## Story
As someone who opens the app with Face ID, I want every backup to use that same passkey, so that I never invent a passphrase or type a token to have one, and nothing new is set up.

The user asked (2 January 2027): "reuse passkey for github backup", and then: "passkey can also upload backup".

## Today (1.56.0)
- The copies on GitHub use the passkey of the app lock, but only after an unlock with Face ID. Who came in with the passphrase sees the switch disabled and "Needs Face ID on an approved device", although their lock has the passkey.
- The shared GitHub token is opened by the same face check, but only on the lock screen.
- The Studio's own backup file asks for a passphrase of 10 characters. About › Backup does not: its file opens with Face ID.
- Nothing in the Studio says that the copy on GitHub has the Studio in it, or lets one make it there.
- The app calls one thing a copy and the other a backup.

## Acceptance Criteria
1. No backup asks for a new passkey. Each uses the one that opens the app, and the app says so where a backup is made.
2. One face check is enough to back up to GitHub: it gives the key of the backup, and opens the shared GitHub token. No passphrase and no token is typed.
3. Who came in with the passphrase can back up, restore and delete: the app asks for Face ID once, and goes on by itself from then on. Until then it says what it waits for, and nothing goes by itself.
4. Studio › Settings › **Save a backup** has both ways: **Back up to GitHub now**, with when the last one was made, and a file.
5. The Studio's file opens with Face ID. A passphrase is optional, for a place where that passkey is not. With a passphrase, versions from 1.54.0 on open it too. Without one they say that the app needs an update.
6. Someone whose lock has no Face ID saves the Studio's file with a passphrase, as before.
7. Everywhere the person reads **backup**, not copy.
8. Files and copies from before open as before.

## Dev Notes
- `js/app.js` `lockPasskey()`: this session's keys, or one face check with the lock's own passkey. Its notes secret opens the shared token (`quietNotesKey`), unless that way in needs the authenticator code, which only the lock screen and the notes ask for.
- The Studio's file: the lock's format (`js/applock.js makeLock`) already has both ways in. Version 3 of the file: a passkey and no passphrase.
- The key for files comes from `backupKeyFrom`, the key for GitHub from `copyKeyFrom`: the same secret under two labels. Neither is kept on the device.
