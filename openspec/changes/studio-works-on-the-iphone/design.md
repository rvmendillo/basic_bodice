# Design

## Context
WebKit reads an X25519 `CryptoKey` in IndexedDB back as `null`, and with it the whole stored value (bug 328001; fixed in its code in November 2026, in no iPhone update found so far). Measured here in WebKit 26.6: AES-GCM, ECDSA P-256 and HKDF keys and plain values survive. WebKit also answers a module request from memory when the page before had preloaded it (`<link rel="modulepreload">`), whatever the service worker would say; a `cache-control` header does not change that.

The owner's Studio on GitHub is in this state: a list that was never signed, one device as owner with a key it lost, requests to join by the same device with new keys, and its first change files, which the phone can still open.

## Goals / Non-Goals

**Goals:** an amount that is shown can be paid; keys survive closing the app; the owner's phone heals by itself, with all records; roles and safety codes are seen and understood; the fault in Safari cannot return unseen.

**Non-Goals:** rewriting saved records; a Studio with a signed list whose only owner lost the key (the backup file is the way, as before); Face ID tests in WebKit (it has no virtual passkeys).

## Decisions
- **Round where money is agreed, not where it is calculated.** `receivable`, the payment plan, the postings and the price read from an order round to the centavo; quotations and orders are made with a rounded price. Old orders become right when they are read. Rejected: a tolerance when comparing (the rest would stay in the books), rounding each cost (the spec's costing examples need exact parts).
- **Private keys kept as ciphertext under a non-extractable AES-GCM key**, both in IndexedDB (`js/keybox.js`). The private half is made extractable, encrypted at once, and used only as a non-extractable key made from it. `wrapKey` does the same and also survives; exporting as a JWK and encrypting was chosen because the owner's iPhone already does both (making the studio key). Rejected: storing it as a plain JWK (readable in a copy of the phone's storage); ECDH on P-256, which Safari keeps (every Studio key, request and sealed file would change, and each device would have to join again); waiting for the iPhone update. The cost is written in `docs/security.md`: a script on this origin could now make a readable copy, where before it could only use the key.
- **The owner's return is narrow.** Only without a signed word, only for the device named as owner, only when this phone knows itself as the owner, and only when it opens a change file written in its name: having the Studio's key is what proves it. Other devices in such a list are not taken over; they ask again.
- **The devices page reads the list for everyone.** The desk (`js/studio/devices-ui.js`) gives the same facts to all and the means to change them to the owner only; the list itself still decides, by its signature. It syncs first when this phone was in the Studio. It asks GitHub only when the Studio was ever used on this phone.
- **An address per content.** The build writes `?v=<hash>` into every reference to an own `.js` or `.css` file, from the files that use no other upwards, so the hash of a file covers what it loads. It works for workers and style sheets too, and needs no import map (older iPhones have none, and workers never). The service worker gives a file of another version only as exactly that one, or an error. Import cycles are refused by the build.
- **Restart only into an active worker.** Safari's engine loads the restarted page from the network while the new worker is still `activating` (8 of 12 tries), and offline that is an error page in an app without a reload button. Waiting for `activated` takes 1 to 9 ms and gave 0 of 9. The wait has an end (3 seconds), and so has the wait for the browser's answer to a check for updates (20 seconds): in this engine it sometimes never came.
- **Safari's engine as its own CI job**, next to the Chrome one. Face ID parts stay in Chrome. A check in the browser tests fails the run when an X25519 key is put into IndexedDB directly. The lines of the Studio are measured at the width of an iPhone: the first run found amounts and a button off the side of the screen.
- **A person's role goes by who is on the phone.** In a shared Studio the phone's own role goes to a person only while nobody else there has a role; it is then kept. In a phone's own Studio an owner counts only while that person is still on the phone.

## Risks / Trade-offs
- A changed file changes the address of every file that uses it, so an update downloads a few more small files.
- A render sent before this version, whose key Safari lost, cannot be opened: the photos must be sent again.
- Backup files saved before 1.54.1 on the iPhone bring the records back. Whether they make a new phone the owner depends on the key that was in them; a new backup is advised.
