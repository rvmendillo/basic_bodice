---
title: 'The Studio works on the iPhone: orders get paid, roles are seen, keys stay'
type: bugfix
ticket: '11-3-studio-works-on-the-iphone'
created: '2027-01-01'
status: built
baseline_revision: '92e429c6e4006b65a2a229121740d14014397725'
route: 'oneshot'
route_source: 'pinned'
risk: 'high'
review: 'none'
review_source: 'pinned'
lenses_ran: []
review_loop_iteration: 0
context:
  - docs/stories/11-3-studio-works-on-the-iphone.md
  - openspec/changes/studio-works-on-the-iphone/proposal.md
  - openspec/changes/studio-works-on-the-iphone/design.md
  - .specify/memory/constitution.md
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** In 1.54.0 an order cannot always be made Paid, because prices keep an unseen fraction of a centavo. On the iPhone the Studio's keys are lost at each start, so sync, roles, safety codes and a render's progress are gone, and an update keeps running the old code until the app is closed.

**Approach:** Whole centavos for what is agreed, paid, billed or booked, with Receive payment where money is owed. Private keys kept wrapped under an AES key. The owner's phone back by itself, strictly. Role and safety code on every device's page. Program files at an address per content. The browser tests also in Safari's engine.

</frozen-after-approval>

## Implementation Notes

- Route oneshot, no review per slice: pinned by the approved plan (one thorough review of the whole codebase follows the releases). The change is high risk because it touches keys and money, so each part has tests in both engines.
- Built in a git worktree from the live version, so the unfinished 1.55.0 stays out.
- All goals kept in one change: they are one release of fixes, approved as such.
- **Payments:** rounding sits in `ledger.js` (`posting`, `receivable`, `paymentPlan`), `reports.js` (`payables`), `quote.js` (`figures`) and `kit.js` (`priced`, `receivables`, `paidAmount`); saved records are not rewritten. Receive payment is one form (`more-ui.js` `owedRow`, `payForm`) for the Money tab and the order; `delivered` serves the button and the stage list.
- **Keys:** `js/keybox.js` keeps the private half as ciphertext (a JWK's parts under a non-extractable AES key) rather than with `wrapKey`: the owner's iPhone already does both steps when it makes the studio key. `roles.js` `deviceKeys` is gone; `link.js` opens a pair in either form.
- **The owner's return:** `link.js` `join({ owner })` with `wroteThere`; `session.js` passes it only for a phone whose place and person were the owner's.
- **People:** `roles.js` `withOwner` (pure, tested); a person without a role on a shared phone is a seamstress once the phone is in a Studio, and the phone's own role is saved for the first person.
- **Approved devices:** `devices-ui.js` `studioDesk` serves everyone; `can` and `why` say who may change a role and why not.
- **Updates:** besides an address per content, the page restarts only into an `activated` worker. Found by the tests in Safari's engine, not in the first design.
- **Surprises:** the live Money tab cut amounts and buttons off at the side of an iPhone (found by looking at a picture, now measured in a test); three tests used a registration request dated December that had run out; Playwright's `waitForFunction` does not wait for an async condition, so two update checks had tested nothing (ESLint refuses it now).
- **Checked with the real live files:** 1.54.0 from `gh-pages` updated to this build in both engines, left open, closed while it waited, and 12 times without a connection in Safari's engine.

## Plan Change Log

## Review Triage Log

## Verification

**Commands:**
- `npm run check` -- lint, unit and browser tests, 100% of lines and functions in every `js/` file
- `npm run e2e:safari` -- the browser parts that need no Face ID, in WebKit
- `npm run e2e:pages` -- the published build
- `npx openspec validate --all --strict` -- every spec and change valid

**Results (1 Jan 2027):** 622 unit tests and 981 browser checks in Chrome 153, 100% of lines and functions; the published build 979 checks in Chromium 158 and 560 in WebKit 26.6, 0 failed; all budgets met; OpenSpec 46 of 46 valid. The first coverage run failed twice on the new keys test closing a page before its coverage was saved; repaired and run again.
