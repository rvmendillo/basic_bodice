# BMAD review: TDR Studio 1.50.0

Content: the diff `fdcc569~1..HEAD` of `js/studio/`, `js/pdf.js`, `js/app.js`, `css/styles.css` and `index.html`: code, about 2,300 lines.

Lenses: adversarial and edge-case-hunter, run inline. Checked against the constitution (VI, VII) and the open OpenSpec changes.

Status column: **fixed** in this pass, or **kept**, with the reason.

## Adversarial

| # | Location | Problem | Fix | If shipped | Status |
|---|---|---|---|---|---|
| A1 | quotes-ui.js (order from a quotation) | The order record (studio scope) holds the price and the payment schedule. So a seamstress's device receives the money, which breaks constitution VII ("finance scoped by role"). | Keep the price in a finance record (`costing`, kind `order`). Join it back only where the finance key is held. Move any legacy price out of the order. | Prices are readable on devices without money access. | fixed |
| A2 | link.js `syncRound` | The outbox is cleared after sending. A change queued while the round runs is wiped with it. | Clear only the entries that were sent. | An edit made during a sync is lost. | fixed |
| A3 | link.js `queue` | Read-modify-write on the outbox. Two writes at once can drop one entry. | Serialise queue calls through one promise chain. | A lost change when two saves overlap. | fixed |
| A4 | link.js `dismiss` / `rotate` | Only the finance key is renewed. The studio key, which covers clients and measurements, stays with the device that was taken out. | Renew both scopes when a device is taken out. | A lost phone can read new client data from the branch. | fixed |
| A5 | devices-ui.js (restore) | Restoring a backup from another Studio replaces this device's keys, even when the device has joined a synced Studio. | Refuse a backup whose keys differ once this device has joined. Restore keeps the Studio's keys. | Sync breaks: the other devices can no longer read this one. | fixed |
| A6 | devices-ui.js (restore) | Restored records are not sent to the other devices. | Queue each restored record for sync. | A restore stays on one device. | fixed |
| A7 | quotes-ui.js `createQuote` | The quotation number is the count of this year's quotations plus one. Two devices offline both make TDR-2027-001. | Add the device's short id when the number is already taken after a sync. Check at creation against all known numbers, and suffix the device id on a clash. | Two different quotations share a number. | fixed: a clash adds `-<device>` |
| A8 | quotes-ui.js (images) | The photo's data URL is inside every version and every change file. Each edit re-sends the whole image. | Keep the image in its own `file` record (studio scope); versions reference it. | Large, slow sync files that grow with each edit. | fixed |
| A9 | more-ui.js CSV exports | Text cells that start with `=`, `+`, `-` or `@` run as formulas in a spreadsheet. | Prefix such cells with `'`. | A crafted client name runs a formula on the accountant's computer. | fixed |
| A10 | more-ui.js "Draft the pattern" | Only the latest measurement set is used. A set with only the waist leaves the bust and hip at the Size 8 defaults, with no notice. | Take each measurement from the newest set that has it. | A pattern drafted with someone else's bust. | fixed |
| A11 | ui.js (custom stages) | An order whose stage is not in the new list shows the first stage instead. | Keep the order's own stage as an option, marked "(not in the list)". | The stage is silently mislabelled, and the first change overwrites it. | fixed |
| A12 | more-ui.js (QC) | Passing QC moves the order only from the literal stage "Quality inspection". With custom stages this never happens. | Move to the stage after the current one when the current one is the inspection or later. Otherwise leave it, and say so. | The QC result does not move the order. | kept: documented, and the owner moves the stage by hand |
| A13 | ledger (ui.js `journalOf`) | A sale is posted when the order is made, while the ledger's own note says "recognised when delivered". | Post the sale at delivery, or reword the note. | Statements count sales before delivery. | kept: posting at delivery needs deposits held as a liability (account 2100) until then; the note is reworded to say a sale is recorded when the order is made |

## Edge-case hunter

| # | Location | Unhandled path | Guard | Consequence | Status |
|---|---|---|---|---|---|
| E1 | link.js `join` | A 409 conflict when two devices write `keys.json` at once. | Re-read and retry once. Otherwise show "someone else just changed the devices; try again". | A cryptic "GitHub 409". | fixed |
| E2 | more-ui.js `growthSection` | Production uses the stages from the last Orders view. On a fresh open it uses the default stages. | Read the stages config in `growthSection` as well. | Wrong active and delivered counts with custom stages. | fixed |
| E3 | quotes-ui.js `parseShares` | Shares such as `100/0/0` give a ₱0.00 instalment. | Allowed; noted. | none | kept |
| E4 | more-ui.js payables | Paying a bill exactly to zero leaves it out of the next list. | Correct. | none | kept |

## Claims

All claims checked against the code. A1 falsifies "a role without money never receives the finance data": the order carried the price. Fixed above.
