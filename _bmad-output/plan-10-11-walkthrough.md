---
title: 'An interactive walkthrough, with instructions'
type: feature
ticket: '10-11-walkthrough'
created: '2026-12-22'
status: built
baseline_revision: '40c2bdc2f43a2117fad5d7a07d0f72066831078f'
route: full
route_source: auto
risk: low
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
context: ['docs/stories/10-11-walkthrough.md', 'openspec/changes/add-walkthrough/proposal.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Traces:** Story 10.11 AC1–AC6; OpenSpec add-walkthrough (walkthrough: A guided tour of each layout; The tour waits for the user's taps; Instructions).

**Problem:** A new user has no guided way into either layout. The user asked for "a walkthrough tips, instructions, and demo", "as interactive as possible".

**Approach:**
- A tour per layout. A ring and a card point at each step's control. Steps on screen-changing controls wait for the user's own tap; Show me makes the tap.
- The tour is offered once per layout at the first start, and About › Take the tour runs it again.
- How to use lists the same steps.
- `js/tour.js` loads on first use.

Success signal: a first-time user finishes either tour by tapping the real controls.

## Boundaries & Constraints

**Always:**
- The tour only moves between screens. It never changes measurements, profiles or settings.
- Text goes in with `textContent`.
- Focus moves to Next, and the text is announced.
- Portrait and landscape; 44 px; axe-clean; reduced motion.
- 100% lines and functions; the shell within budget.

**Never:**
- Show me on a step that would change data (choosing a style, typing a measurement).
- Tips that interrupt use beyond the one first-start offer.
- Tour steps inside modal sheets: the top layer would cover the card.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| AC1 | First start | no `bodice.toured.v1` | toast offer; flag set | not offered again |
| AC2 | Step through | Next, Back, Escape, × | n of N; the ring on the control; the screen follows | ends cleanly; no overlay left |
| AC3 | Show me / own tap | a Draft or See the pattern step | moves on, on the right screen | — |
| AC4 | Designer | layout designer | 8 steps from Styles | — |
| AC5 | How to use | About › How to use | both lists (10, 8) and Take the tour | offline, not cached: says to connect once |
| AC6 | Landscape | 844×390 | the card on screen; the ring follows | the ring is hidden if the control is not shown |

</frozen-after-approval>

## Code Map

- `js/tour.js` (new; draft in the scratchpad `tour/`) -- TOURS, tourOf, startTour (ring, card, go/place/stop, act 'click'), renderHelp.
- `js/app.js` -- before `// ---------- profiles ----------`: takeTour, openHelp, offerTour (TOURED flag); bound with the designer's handlers; offerTour after the start view.
- `index.html` -- About: `#tour-start`, `#help-open`; `#sheet-help` dialog before `#sheet-style`.
- `css/styles.css` -- `.tour*`, `.help-*`.
- `js/offline.js` -- a "Tour" package (`js/tour.js`); `tests/e2e/run.mjs` Downloads rows go from 7 to 8.
- `tests/e2e/run.mjs` -- newPage marks the tour offered (sessionStorage guard) unless a test removes the flag; the tour block after the designer's.

## Tasks & Acceptance

**Execution:**
- [x] `js/tour.js`, `tests/tour.test.mjs` -- AC2–AC5
- [x] `index.html`, `css/styles.css` -- AC2, AC5, AC6
- [x] `js/app.js` -- AC1, AC5
- [x] `js/offline.js`, e2e Downloads rows -- offline
- [x] `tests/e2e/run.mjs` -- the matrix rows
- [x] docs (user guide, decisions, CHANGELOG), 1.41.0 in 4 places + e2e

**Acceptance Criteria:**
- WHEN the tour ends, the system shall leave no overlay, listener or ring behind.

## Implementation Notes

The subagents are unavailable until Dec 25, so the work is implemented directly in this session from the drafts. The Quick lens also ran in this session.

- The tour's styles are in `css/tour.css`, loaded with `js/tour.js` (`ready`), so the shell stays inside its budget (320 KB).
- A "Tour" package (`js/tour.js`, `css/tour.css`) keeps it offline. The Downloads list has 8 rows.
- The designer's home (Styles) gained the Class notes and About buttons: without them, About (and so the tour) was out of reach there.

## Review Triage Log

### Pass 1 (quick, in-session): high 1, medium 3, low 1
| Verdict | Route | Finding | Evidence / action |
|---|---|---|---|
| high | patch | Step 2 ringed `#mtable`, which is on the Draft screen: off screen, and the card left the viewport. | Repro at 664 px: ring at 2026 px. Now `#fields .cell` on Measure; a unit test checks each target sits on its step's screen; the card is clamped on screen. |
| medium | patch | The designer's home had no About button, so the tour and How to use were out of reach in that layout. | Styles had no header buttons. Class notes and About added there; e2e. |
| medium | patch | The first-start offer toast stayed over the card. | Seen in the repro screenshot. Toasts are dismissed when the tour starts. |
| medium | patch | Switching layout mid-tour left the other layout's steps running. | Its targets were hidden. setLayout now ends the tour; e2e. |
| low | patch | Shell over budget by the tour's CSS. | budgets test. `css/tour.css` loads with the tour. |

## Verification

**Commands:**
- `node --test tests/tour.test.mjs tests/offline.test.mjs` -- expected: pass
- `npm run check` -- expected: exit 0, 100% lines and functions
- `npm run e2e:pages`; `node --test tests/perf/budgets.test.mjs tests/docs.test.mjs` -- expected: pass
