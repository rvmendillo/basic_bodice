# Proposal

## Why
Story 11.3. The owner cannot make an order Paid after it was delivered, and does not see Studio roles or safety codes on the Approved devices page. Both are faults in 1.54.0. A price kept an unseen fraction of a centavo, so paying what is shown never settled it. And Safari loses the kind of key the app stored, so the owner's iPhone made a new key at each start, asked itself to join, and hid the roles because it was not known as the owner. The browser tests ran in Chrome only. Running them in Safari's engine for the first time showed one more: after an update the old code went on running until the app was closed.

## What Changes
- **Whole centavos:** what is agreed, paid, billed or entered in the books is rounded to the centavo. Costs in between stay exact. Records saved before become right without being rewritten.
- **Receive payment** on the order and on each line of who owes what, filled in; offered when an order is delivered with money owed.
- **Keys that stay:** the Studio's key pair, a render's one-time key and a backup's key are kept sealed under an AES key that cannot be read out. Safari and Chrome read that back.
- **The owner's phone comes back by itself** when it lost its key before the list was signed, under strict conditions.
- **A person without a role** on a phone in a shared Studio sees what a seamstress sees, not the phone's role. An owner who is no longer on the phone no longer blocks its own Studio.
- **Approved devices:** the page of every device shows its Studio role and its safety code, and says what they are for and who can change them.
- **The Dressmaker's clients** are in every list of the Studio, whichever tab is opened first.
- **Updates:** each program file has an address of its own for each content, so no browser goes on with an older file. The app restarts only once the new version is fully in charge, so it also opens without a connection.
- **The Studio's lines fit an iPhone:** amounts and buttons no longer run off the side.
- **Tests in Safari's engine**, here and on GitHub. Nothing is published unless both engines pass.

Constitution: VII (amended to 1.6.0: whole centavos for what is agreed, paid, billed or entered; sealed records, roles), V (keys, fails closed), VI (a render's one-time key never leaves the device), IV (iPhone first, offline), II (tests).

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `studio-accounting`: whole centavos settle an order or a bill; Receive payment where money is owed.
- `studio-costing`: where money keeps its fractions and where it does not.
- `studio-quotations`: amounts on a quotation that add up.
- `studio-data`: keys that every browser keeps; the owner's phone back by itself.
- `studio-roles`: role and safety code on every device's page; people without a role.
- `studio-atelier`: one list of clients on every tab; lines that fit an iPhone.
- `app-updates`: the new version's own code after a restart, in every browser, also offline; a check that the browser does not answer.

## Impact
- `js/keybox.js` (new), `js/studio/*`, `js/studioui.js`, `js/app.js`, `index.html`, `js/update.js`, `css/styles.css`, `scripts/build-pages.mjs`, `sw.js`, `tests/`, `.github/workflows/ci.yml`.
- No change to the vault, users-file or lock formats, to device keys, or to `keys.json` and the sealed change files. A device on 1.54.0 goes on working next to a new one.
- In the published build each reference to an own program file carries the file's hash (`?v=`). An update also downloads the files that use a changed one.
