# Story 11.6: A copy of one's own, by itself, encrypted

Status: done (1.56.0, live 2 January 2027)
Parent: story 11.0 (G3, G5, G7), after stories 8.5 (automatic backups) and 11.1

## Story
As someone who uses the app on my own phone, I want everything on it to be kept safe on GitHub without doing anything, so that a lost or cleared phone costs me nothing. Nobody but me may read it.

The user asked (1 January 2027): "make all data and profiles per devices approved autosync to github but encrypted", and answered: "separate copy unless maybe theres an organization id that will allow online sync between roles and devices". The plan they approved changes the sentence "Nothing is uploaded".

## Today
Ten automatic backups with Face ID stay on the phone, and hold the profiles only. The Studio's own file needs a hand and a passphrase. A phone that is lost, or cleared, loses what was not saved by hand.

## Acceptance Criteria
1. On an approved device, one copy of everything that belongs to the person goes to the repository by itself: profiles, preferences, and the Studio's records, log and keys.
2. It is encrypted on the phone under a key that only that person's Face ID gives. Nothing can be read from it: no name, no number, no owner. The folder's name says nothing.
3. It is sent after a change, at most every 10 minutes, and when the app goes to the background. Only what changed is sent.
4. Kept: the newest copy, and one for each of the last 7 days that had one. Older ones are gone from GitHub's branch, and do not pile up in its history.
5. It is on for approved devices. The app says so once, in plain words, and **About › Backup** has the switch, when the last copy was made, and **Delete my copies from GitHub**.
6. **Restore from GitHub** on a new phone, with the same Face ID passkey: choose the day, and everything is there. What is newer on the phone stays.
7. Never in it: the 3D face, its photo and the numbers fitted to it, the app lock, passkeys, this device's own keys, the GitHub token in readable form.
8. Without a connection, without a token, or with the app locked, nothing is lost and nothing nags: the copy waits.
9. Backup files and automatic backups from before still open. The ten automatic backups on the phone go on holding the profiles: the Studio's records there keep their own earlier states (story 11.4).

## Dev Notes
- One branch per device, `copy-<random>`, with a single commit without parents, moved by force: unchanged files are reused by their hash, so a copy costs only what changed.
- The key comes from the same Face ID secret as the automatic backups (`js/backup.js` `backupKeyFrom`), with a label of its own.
- CI never runs on these branches.
