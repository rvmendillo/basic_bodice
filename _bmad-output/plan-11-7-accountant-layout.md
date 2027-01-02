---
title: 'A layout for someone who knows QuickBooks'
type: feature
ticket: '11-7-a-layout-for-an-accountant'
created: '2027-01-02'
status: in-progress
baseline_revision: '56cdccc9d5390f73b58bfd8e03545ade6cfada71'
route: 'oneshot'
route_source: 'pinned'
risk: 'high'
review: 'none'
review_source: 'pinned'
lenses_ran: []
review_loop_iteration: 0
context: ['openspec/changes/layout-for-an-accountant/design.md', 'openspec/changes/layout-for-an-accountant/specs/studio-accounting/spec.md', 'openspec/changes/layout-for-an-accountant/specs/studio-screens/spec.md', 'docs/studio/guide.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The owner worked as an accountant with QuickBooks. The Studio has other places and words, an account cannot be reconciled, a month cannot be closed, a client gets no statement, and the rent is typed every month.

**Approach:** The layout of QuickBooks Online for the owner and accounting (Dashboard, Sales, Expenses, Reports, Atelier; tables with filters, totals and actions), with Reconcile, Close the books, Statement of account (PDF) and Recurring expenses. The other roles keep their Studio. Money stays exact, and the books balance in every case.

</frozen-after-approval>

## Implementation Notes

- One release, approved as a whole on 1 and 2 January 2027; its parts are the tasks of the OpenSpec change `layout-for-an-accountant`.
- Risk is high because the books are shown and guarded here: a wrong figure would be believed.

## Verification

**Commands:**
- `node --test tests/studio-*.test.mjs` -- expected: all pass
- `E2E_PART=studiobooks node tests/e2e/run.mjs` -- expected: 0 failed
- `npm run check` -- expected: 100% of lines and functions of `js/`
- `npm run audit:ui` -- expected: nothing found in eight ways
