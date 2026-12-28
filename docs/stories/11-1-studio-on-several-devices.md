# Story 11.1: The Studio on several devices, run from the approved devices page

Status: done (1.54.0, 28 December 2026)
Parent: story 11.0 (G2, G3, G5, 4F)

## Story
As the owner of TDR Atelier, I want to give each person's device its Studio role on the page where I approve devices. I want the shared GitHub token to work everywhere in the app, not only after the class notes were opened. I want to approve a device by scanning its QR code. My clients should be the same people in the Dressmaker layout and in the Studio, on every device.

The user asked: "i want roles to be set on approved devices page and i want the github token accessible across the app not just when i opened the class notes", "qr approval is missing" (answer: both sides, showing and scanning), "clients in dressmaker should be same clients in studio", "cant check the progress of uploaded photos in studio render".

## Cause
- **Roles** were set in Studio › Today, for devices that had already asked. The Studio's device id was its own random one, so it could not be matched with the approved devices.
- **The token** in the users file opens with the notes' key, and that key was only there after the notes had been opened.
- **The QR code** was drawn one dot per square (117 squares across), and an iPhone gives a web page a 640 × 480 picture: no camera could read it. There was no scanner either.
- **Trust:** every approved device holds the same GitHub token, so any of them, or anyone with the token, could write the Studio's list of devices. Reviewing the roles page showed that a role was only as good as that file.

## Acceptance Criteria
### Roles
1. Approved devices › Edit has a **Studio** group, shown to the Studio's owner only: the role (six, or not in the Studio), what the state is (in the Studio as …, gets it when it opens the Studio, asks to join with its safety code, not in the Studio) and **Let it in**. Each device in the list shows its role.
2. A role can be given before the device has opened the Studio. The first time it asks, it is let in by itself with that role, except a role that sees money: that waits for the owner's tap, with the safety code shown.
3. Taking a device out, or giving it a role without money, renews the Studio's keys. A device removed from the class notes also leaves the Studio.
4. The Studio uses the device's own id. A device that joined with a random one before 1.54 keeps it, and is matched.
### Trust
5. The list of devices is signed by the owner (ECDSA P-256). A list that is not the owner's word is not followed: devices keep what they have, and the owner's next sync puts it right. Only requests to join are unsigned.
6. A list deleted from GitHub, or an older one put back, is noticed and put right by the owner's **Sync now**. A Studio started again by another device is followed only if the person says so.
7. A backup file makes a new phone the owner again, also when keys were renewed after it was saved. A backup from before 1.54 restores the records only.
8. A Studio shared before 1.54 goes on as it is; its owner's first sync signs the list.
### No lost work
9. Changes made on two devices, offline or at the same moment, are all kept. A payment recorded while a money role is being taken back is still sent. A device that comes back after its files were lost sends its records again.
### The token
10. The shared token works wherever it is needed (publishing, Studio sync, Studio render, reading the progress) once the person has unlocked the app, without opening the notes. It is kept only as before: sealed in the users file, or on the device under the person's lock.
11. A render that is being made says which step it is at, checks by itself while the sheet is open, and says plainly when it failed or cannot be seen with this token.
### QR
12. A request's QR code is large enough for a phone's camera on every screen that shows it, on the lock screen too, without internet.
13. Approve a registration offers **Scan the QR code** (rear camera) and **Choose a photo of it**. The code fills in the request, says whom it is from with its safety code, and still needs the tap on Approve.
### Clients
14. The Dressmaker's clients and the Studio's are one list, on every device: a client, a new name or a new measurement made on one shows on the other after a sync. Nothing is overwritten: each measurement set stays with its date.
15. Tests: units with a made-up GitHub (`tests/studio-*.test.mjs`, `tests/qrscan.test.mjs`), and `tests/e2e/studio.mjs` with two and three real browsers. All names, clients and amounts are made up.

## Tasks
- [x] `js/studio/word.js`, `link.js`, `roles.js`, `sync.js`, `store.js`, `backup.js`, `session.js`: the signed list, keys, sync and backup
- [x] `js/studio/devices-ui.js`, `people.js`; the Studio group in Edit (`js/app.js`, `index.html`)
- [x] One token source in `js/app.js`; `js/studioui.js`: the progress
- [x] `js/qrscan.js`, `vendor/jsqr/`: scan, and codes large enough to read
- [x] Tests, docs (`docs/security.md`, user guide, Studio README), version 1.54.0

## Dev Notes
- What the design cannot promise is written in `docs/security.md` (The Studio on several devices): the 6-digit safety code guards against mistakes, not against someone who has the token and time; after a phone is lost, change the GitHub token too.
