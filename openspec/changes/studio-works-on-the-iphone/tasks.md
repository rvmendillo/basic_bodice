# Tasks

## 1. Payments
- [x] 1.1 Whole centavos in what is owed, paid, planned, billed and entered (`ledger.js`, `reports.js`, `kit.js`, `quote.js`, `quotes-ui.js`, `more-ui.js`, `ui.js`)
- [x] 1.2 Receive payment on the order and the who-owes list; offered on delivery (`more-ui.js`, `ui.js`)

## 2. Keys and the owner
- [x] 2.1 `js/keybox.js`; the Studio's pair, a backup's key, a render's one-time key (`session.js`, `devices-ui.js`, `studioui.js`)
- [x] 2.2 The owner's phone back by itself (`link.js`, `session.js`)
- [x] 2.3 A person without a role; an owner who is no longer on the phone (`session.js`)

## 3. Screens
- [x] 3.1 Role and safety code on every device's page, explained (`devices-ui.js`, `app.js`, `index.html`)
- [x] 3.2 The Dressmaker's clients on every tab (`people.js`, `ui.js`)
- [x] 3.3 Lines that fit an iPhone (`css/styles.css`)

## 4. Updates
- [x] 4.1 An address per content (`scripts/build-pages.mjs`, `sw.js`)
- [x] 4.2 Restart only once the new worker is fully in charge; an end to waiting for the browser (`js/update.js`)

## 5. Tests and docs
- [x] 5.1 Unit tests: all sample prices become paid; keys in a store that loses them; the owner's broken Studio heals with all records
- [x] 5.2 Browser tests in Safari's engine, and the check on stored keys (`tests/e2e`), a job on GitHub (`.github/workflows/ci.yml`)
- [x] 5.3 User guide, `docs/studio/README.md`, security, testing, architecture, deploy, decisions, CHANGELOG

## 6. Gate and ship
- [x] 6.1 `npm run check` with 100% lines and functions, budgets, one full run in Chrome 153
- [ ] 6.2 Version 1.54.1, deploy, check the live site
