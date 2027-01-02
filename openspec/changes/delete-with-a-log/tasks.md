# Tasks

## 1. Records and the log
- [x] 1.1 A record and its log entry in one transaction, or neither (`store.js`, `audit.js`, `seal.js`; `tests/studio-store.test.mjs`, `tests/studio-audit.test.mjs`)
- [x] 1.2 Delete, what goes together, bring back; deleted ones in no list, total or export (`store.js`, `belongs.js`, `records.js`)
- [x] 1.3 Records, actions and fields in words (`words.js`)
- [x] 1.4 The log between devices: sent, taken, put right, made small; entries from before joining sealed anew (`logsync.js`, `sync.js`, `session.js`)
- [x] 1.5 The log kept so far is taken over, once; the log in a backup and back (`store.js`, `backup.js`)

## 2. Screens
- [x] 2.1 The page that deletes, Undo, Bring it back (`delete-ui.js`, `kit.js`), on every kind of record
- [x] 2.2 Void in the words of the books: money, bills, stock, entries (`money-ui.js`, `books-ui.js`, `stock-ui.js`)
- [x] 2.3 The Audit log and the deleted records, with filters and a search (`audit-ui.js`, `find.js`)
- [x] 2.4 The log as a table in the exports (`export.js`)

## 3. Tests and docs
- [x] 3.1 Browser: every kind deleted and brought back with the same books (`tests/e2e/studio-log.mjs`), two phones (`tests/e2e/studio.mjs`)
- [x] 3.2 Constitution VII 1.7.0, user guide, `docs/studio/`, decisions, architecture, security, testing, CHANGELOG
- [x] 3.3 `npm run check` with 100% lines and functions, budgets, the Pages build, `npm run audit:ui`, Safari's engine
- [x] 3.4 Version 1.56.0, deploy, check the live site
