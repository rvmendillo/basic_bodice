# Tasks

## 1. The rules
- [x] 1.1 Books: the journal from the records with cancelled ones taken back, periods, ledger, stock check (`books.js`, `ledger.js`; `tests/studio-books.test.mjs`)
- [x] 1.2 Rates, pricing settings, each material's markup, payment methods (`settings.js`; `tests/studio-settings.test.mjs`)
- [x] 1.3 A quotation's versions as records; the order and its price from them (`versions.js`; `tests/studio-versions.test.mjs`)
- [x] 1.4 One reading of the records, photos apart, opened once (`records.js`, `store.js`; `tests/studio-store.test.mjs`)
- [x] 1.5 Tables, JSON, .zip and messages (`export.js`, `message.js`; `tests/studio-export.test.mjs`)

## 2. The screens
- [x] 2.1 Forms, lists, parts and drawing again (`kit.js`, `ui.js`, `session.js`); half-typed forms survive (browser test)
- [x] 2.2 Today (`today-ui.js`)
- [x] 2.3 Clients and the design library (`clients-ui.js`, `designs-ui.js`)
- [x] 2.4 Costing, materials, suppliers, rates (`costing-ui.js`, `stock-ui.js`)
- [x] 2.5 Orders, quotations, stages, messages (`orders-ui.js`, `quotes-ui.js`)
- [x] 2.6 Money, statements, books, growth, exports (`money-ui.js`, `growth-ui.js`)
- [x] 2.8 Tour and Help for the Studio (`js/tour.js`, `index.html`)
- [x] 2.9 Approved devices in rows, a page for each, Scan before Paste (`js/app.js`, `index.html`)
- [x] 2.10 Finding one's way: pages and Back with the browser's history (`nav.js`), Find and Add (`find.js`, `find-ui.js`), Settings in one place (`settings-ui.js`), an order's and a client's parts as pages, Money and Growth in rows; unit and browser tests

- [x] 2.11 Parts that load when needed are tried again (`js/ondemand.js`); taps and scrolling as an iPhone needs them; the PDF's letters and long texts

Moved to 1.56.0: the Studio in the automatic backups (was 2.7).

## 3. UI and UX audit
- [x] 3.1 `scripts/ui-audit.mjs`: every screen on iPhone and iPad, both orientations, light and dark, made-up data
- [x] 3.2 Findings in `_bmad-output/ui-audit-1-55.md`; each fixed

## 4. Docs
- [x] 4.1 User guide, `docs/studio/`, decisions, architecture, security, testing, CHANGELOG; story 11.0's status

## 5. Gate and ship
- [x] 5.1 `npm run check` with 100% lines and functions, budgets, the Pages build
- [x] 5.2 Version 1.55.0, deploy, check the live site
