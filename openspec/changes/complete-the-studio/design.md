# Design

## Context
See proposal.md for why. In 1.54 each tab was drawn whole from the store by `ui.js`, `more-ui.js` and `quotes-ui.js`, with every form open. Each list read and opened all records of its type, photos too. A quotation held its versions in one field, so the later of two offline revisions replaced the other's.

## Goals / Non-Goals
**Goals:** one way of drawing for every tab that never loses typed text; one reading of the records per drawing; corrections that keep history; records that merge between devices without a lock.
**Non-Goals:** replying in Messenger, tax forms, several businesses, editing one record on two devices in the same field at the same time (the later one still wins).

## Decisions
- **A tab is drawn whole each time, from one reading (`records.js`), and half-typed forms are carried over.** Each form's element has a key; when the tab is drawn again, an element with that key that holds changed fields is put in the new drawing instead of the new one, or waits out of sight when its place is not shown. Alternatives: parts that redraw themselves (many small states to keep right), or a framework (a dependency and a build step the app does not have).
- **Forms open in place (`<details>`)**, not in a dialog: they keep their text when the person goes to another tab to look something up, and need no focus trap.
- **Pages over the tab that is on screen** (`nav.js`). Each tab keeps its own stack of pages, as an iPhone app does; an order opened from Today stays on Today, and Back leads there. Alternatives: opening it on the Orders tab (Back then had to know which tab one came from), or dialogs (no list beside them on an iPad, and a focus trap to get right).
- **One entry in the browser's history for each page**, so that the swipe and Android's Back close a page and not the app. The entry holds a number and the page's ids, no names. Where a browser refuses entries (a sandboxed frame) the Back button works without them.
- **Find and Add are pages too**: what was typed in Find is still there after looking at a result, and nothing new has to be learned to leave them.
- **An order's parts are pages, not folds.** Folds made the page seven phone screens long, and three deep in places.
- **Corrections cancel, they do not change.** A payment, expense, bill or stock move is archived with the day and the reason. The journal keeps its entry and posts the reverse on that day, so a month that is over stays as it was. Changing one is cancelling it and recording a new one that names it.
- **A quotation's versions are records of their own**, `<quotation>.<rev>` for those kept inside from before. An order made from a quotation has an id that comes from it, so two devices that both make it make one.
- **Settings have fixed ids** (`rate-<activity>`, `setting-costing`, `mat-<material>`), so two devices change one record.
- **Photos and receipts are records of their own** whose ids start with `file-`, so a list never reads them.
- **The Studio in the automatic backups** moved to 1.56.0: there each device gets an encrypted copy of its own on GitHub, made the same way.
- **Safari:** a screen's container queries make Safari lay a page out once before its new contents are there, which threw the reader to the top: the page keeps its height while it is exchanged (`kit.js` `put`). A tap is lost when what is under the finger is replaced or moves between finger down and up, and the field one typed in reports its change just then: figures are written into the text that is there (`kit.js` `say`).
- **The audit** (`scripts/ui-audit.mjs`, rules in `tests/e2e/inspect.mjs`) opens every page by the list of pages that Find has (`PAGE_NAMES`), so a new one cannot be forgotten.

## Risks / Trade-offs
- [Drawing a whole tab costs more than a part] → lists show twenty rows; records are opened once and kept in memory while their content is the same.
- [A half-typed form keeps choices from an older drawing] → its lists of choices are brought up to date when it is carried over, and what is saved is checked against a fresh reading.
- [A device still on 1.54 does not show a version made on 1.55] → it says that something newer waits; the app updates itself.
- [CSV and JSON files are not encrypted] → the app says so each time.

## Migration Plan
Nothing is converted. Prices still kept in an order from before 1.50 are moved out as before. Rolling back to 1.54 leaves the new records in place, unread.
