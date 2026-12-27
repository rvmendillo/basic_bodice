# Tasks

## 1. The Studio's devices
- [x] 1.1 The device's own id; roles given beforehand; let in, change, take out (`js/studio/link.js`, `devices-ui.js`)
- [x] 1.2 The Studio group in Approved devices › Edit, a badge per device; a removed device leaves the Studio (`js/app.js`, `index.html`)
- [x] 1.3 The signed list, a new owner key, putting it right, a Studio started again (`js/studio/word.js`, `link.js`, `session.js`)
- [x] 1.4 A role per person on a shared device

## 2. No lost work
- [x] 2.1 Sync: order of changes, lost answers, a role taken back, files gone, tidying (`js/studio/sync.js`, `link.js`, `store.js`)
- [x] 2.2 Backup with its own key pair; restore on a new phone (`js/studio/backup.js`)
- [x] 2.3 Stock used on two devices offline (`js/studio/inventory.js`)

## 3. Token, QR, clients, render
- [x] 3.1 One token source, also without opening the notes (`js/app.js`)
- [x] 3.2 QR codes that a camera reads; scan with the camera or from a photo (`js/qrscan.js`, `vendor/jsqr/`)
- [x] 3.3 One list of clients across devices (`js/studio/people.js`)
- [x] 3.4 The Studio render's progress, one check at a time (`js/studioui.js`)

## 4. Tests and docs
- [x] 4.1 Unit tests with a made-up GitHub; a Studio from before 1.54
- [x] 4.2 Two and three real browsers (`tests/e2e/studio.mjs`)
- [x] 4.3 User guide, `docs/studio/README.md`, `docs/security.md`, CHANGELOG, decisions

## 5. Gate and ship
- [x] 5.1 `npm run check` with 100% lines and functions, budgets
- [ ] 5.2 Version 1.54.0, deploy, check the live site
