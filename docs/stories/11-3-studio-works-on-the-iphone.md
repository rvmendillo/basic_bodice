# Story 11.3: The Studio works on the iPhone: orders get paid, roles are seen, keys stay

Status: done (1.54.1, 1 January 2027)
Parent: story 11.0 (§3, G2, §4F), after stories 11.1 and 10.15

## Story
As the owner of TDR Atelier, I want an order to be Paid when everything was paid. I want to see each device's Studio role and its safety code on the Approved devices page, and what they are for. I want my iPhone to stay the Studio's owner when I close the app, and a render to still be there.

The user asked: "ive got issue on the money tab and cant make order paid even after delivered", "i cant see the purpose of studio roles and sagety code its not visible in the approved devices setiings", "use client data from dressmaker to be reusable in studio".

## Cause
- **Payments:** a price from the costing keeps a fraction of a centavo. Paying exactly the amount shown left that fraction, so the order stayed "partial · ₱0.00 left". Of 2,772 sample prices, 1,106 could never become paid. Nothing offered to record the payment where the money is owed, and "Delivered" said nothing about it.
- **Keys:** Safari reads an X25519 key stored in IndexedDB back as nothing ([WebKit bug 328001](https://bugs.webkit.org/show_bug.cgi?id=328001), fixed in WebKit's code in November 2026). The Studio's key pair, the one-time key of a render and a backup's key were stored that way. At each start the iPhone made a new key and asked itself to join its own Studio. The browser tests ran in Chrome only, so this was not seen.
- **Roles:** the page showed the role and the safety code only on a phone it knew as the Studio's owner, and said nothing otherwise. With the lost key no phone was.
- **People:** a person who restored access on the same phone got a new id, and the saved role belonged to the old one. A second person on a shared phone had the phone's role, money included.
- **Updates:** after an update, Safari's engine goes on with the program files that the page before had loaded ahead. The new page ran the old code until the app was closed. And while the new worker was still starting, Safari loaded the page past it, which without a connection is an error page.
- **Width:** long lines of the Studio did not wrap, so on an iPhone amounts and buttons were off the side of the screen.

## Acceptance Criteria
### Payments
1. The price agreed with a client, a payment, a supplier's bill and every entry in the books are whole centavos. Costs in between stay exact. Paying the amount shown settles it, for orders and bills that were saved before too; saved records are not rewritten.
2. **Receive payment** is on the order and on each line of who owes what, for the roles that see money. The balance, today's date and the method used last are filled in. One tap records it.
3. When an order becomes Delivered with money owed (the button or the stage list), the app says how much is owed and opens the payment form. An order at ₱0 counts as paid and does not stop the books.
### Keys
4. The Studio's key pair, a render's one-time key and a backup's key survive closing the app in Safari's engine and in Chrome. A key Chrome kept the earlier way goes on working. No device registers again.
5. A test fails when a private key of this kind is stored directly again.
### The owner
6. The phone that owned the Studio and lost its key is its owner again at its next sync, by itself. This needs all of: a list that was never signed, which names this device as its owner; a phone that was the owner's; changes written in its name that it can open. It then signs the list and sends everything again. Any other device asks to join as before.
7. On a phone in a shared Studio, a person without a role of their own sees what a seamstress sees until the owner gives them a role. On a phone whose Studio is its own, when the earlier owner is no longer one of its people, its owner is whoever is alone on it, or the first who has no role yet.
### Roles and the safety code
8. The page of every approved device shows its **Studio role** and what a role decides: the Studio tabs that person sees, and whether they see prices and money. It can be changed by the Studio's owner. Everyone else reads who can change it and where.
9. It also shows the device's **safety code**, six digits, and what it is for: that device shows the same code in Studio › Today; compare them before letting it in. A device that never opened the Studio has none yet, and the page says so.
10. Opening Approved devices is enough to bring the owner's phone back (criterion 6).
### Clients
11. The Dressmaker's clients are in every list of the Studio (orders, quotations, costings), whichever tab is opened first.
### Updates
12. After an update the new version's own code runs at once, in Safari too: each program file has an address of its own for each content. The app restarts only once the new version is fully in charge, so it opens without a connection as well.
### On an iPhone
14. No line of the Studio runs off the side of an iPhone's screen.
### Tests
13. The browser tests also run in Safari's engine (WebKit), here and in a job of their own on GitHub, for every part that needs no Face ID. Nothing is published unless both jobs pass. All names, clients and amounts are made up.

## Tasks
- [x] `js/studio/ledger.js`, `quote.js`, `quotes-ui.js`, `kit.js`, `reports.js`, `more-ui.js`, `ui.js`: whole centavos, Receive payment, Delivered
- [x] `js/keybox.js` (new), `js/studio/session.js`, `js/studio/devices-ui.js`, `js/studioui.js`: keys that stay
- [x] `js/studio/link.js`, `session.js`: the owner's return, roles of people
- [x] `js/app.js`, `index.html`, `js/studio/devices-ui.js`: role and safety code on every device's page
- [x] `js/studio/people.js`, `ui.js`: one list of clients on every tab
- [x] `scripts/build-pages.mjs`, `sw.js`, `js/update.js`: an address per content, a restart into an active worker
- [x] `css/styles.css`: lines that fit an iPhone
- [x] `tests/e2e`: Safari's engine; `.github/workflows/ci.yml`: its job
- [x] Docs (user guide, Studio README, security, testing, architecture, deploy, decisions, CHANGELOG), version 1.54.1

## Dev Notes
- Measured in WebKit 26.6: an X25519 `CryptoKey` in IndexedDB comes back as `null`; AES-GCM, ECDSA P-256 and HKDF keys and plain values come back. Three ways to keep the private half under an AES key were tried; all survive there and in Chromium. With the earlier way, `tests/e2e/keys.mjs` loses both the Studio key and a render there, as the owner saw.
- Three tests used a registration request dated 21 and 22 December. Requests run out after 7 days, so from 30 December on no release could have passed. They carry today's date now, or set the clock. The unit tests were also run with the clock 800 days ahead.
- WebKit has no virtual passkeys, so Face ID itself is tested in Chromium only, and by the owner on the iPhone.
