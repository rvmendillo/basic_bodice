# Tasks

## 1. Build
- [x] 1.1 `scripts/build-pages.mjs`: hashes and a build mark in `sw.js`
- [x] 1.2 `sw.js`: check each file, install whole or not at all, phone first, wait, take over, only its own caches
- [x] 1.3 `js/update.js`: moments, once a session, the offer, what to say
- [x] 1.4 `js/app.js`, `index.html`: About › Updates, half-typed forms and running work, the downloads switch apart

## 2. Tests and docs
- [x] 2.1 Unit: `tests/sw.test.mjs`, `tests/update.test.mjs`
- [x] 2.2 Browser: `tests/e2e/update.mjs` (1.53.1 to this version, this version to a test one)
- [x] 2.3 Real old builds (1.22.0 to 1.53.1) behind a server that caches for 10 minutes
- [x] 2.4 User guide, `docs/security.md`, CHANGELOG, decisions

## 3. Gate and ship
- [x] 3.1 `npm run check` with 100% lines and functions, budgets
- [x] 3.2 Version 1.54.0, deploy, check the live site and its hashes
