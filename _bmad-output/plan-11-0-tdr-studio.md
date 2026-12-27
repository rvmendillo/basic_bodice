---
title: 'TDR Studio slice 11.1/11.2 core: exact money, units, costing, inventory'
type: feature
ticket: '11-0-tdr-studio'
created: '2026-12-27'
status: built
baseline_revision: 'f821b7c77d2ae4e9a34cfa0a7689e1bb2c5cc0cc'
route: full
route_source: auto
risk: high
review: none
review_source: pinned
lenses_ran: []
review_loop_iteration: 0
context: ['docs/stories/11-0-tdr-studio.md', 'openspec/changes/add-tdr-studio/design.md', '.specify/memory/constitution.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Traces:** story 11.0 §1E, §1F, §1G, §1I, §1J, G6; costing and inventory rules 1–14; acceptance tests 1–7; specs studio-inventory, studio-costing.

**Problem:** TDR Atelier needs garment costs to the centavo: different purchase and consumption units, purchase batches at different prices, remnants and wastage, editable labor rates, and three pricing methods compared side by side. Today the app has none of it.

**Approach:** Four pure, UI-free ES modules under `js/studio/`, exact by construction (BigInt rationals), each with unit tests that reproduce the source's worked examples. The views, store, sync and roles come in later tasks of this plan (slice 11.1 store and UI).

## Boundaries & Constraints

**Always:**
- Money is exact: BigInt rationals, shown in PHP and rounded half up to ₱0.01 only at display. No binary floats in any money path (constitution VII).
- Fabric width is an attribute, never a consumed quantity.
- Purchase prices stay apart from selling values; the material markup is applied once.
- Batches are immutable purchase events. Stock is derived from events; an event id applied twice counts once. Historical batch costs never change.
- The three methods stay separate:
  - no cost-plus profit on a multiplier price;
  - overhead on a multiplier only when configured;
  - multipliers apply to labor only.
- Every override needs a note.

**Never:** a UI, storage, sync or roles in this slice. No floats for money. No mutation of inputs (results are new frozen objects).

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| T1 | Chiffon | ₱250/yd, width 60", 45" used, markup 15% | cost ₱312.50; selling ₱359.38 | width never used as length |
| T2 | Zipper partial/whole | ₱60, 24", 20" used | partial ₱50; whole ₱60 | — |
| T3 | Beads | ₱180 per 100 g, 15 g | ₱27 | — |
| T4 | Labor | 2×350, 5×300, 4×250, 3×200, 15×250, 5×200 | 34 h, ₱8,550 | partial hours (1.5) accepted; negative hours refused |
| T5 | Methods | material 5,040, markup 15%, labor 8,550, overhead 10%, profit 25% | cost-plus 19,001.25 (MSV 5,796; OH 855; production 15,201; profit 3,800.25); 2.5× 27,171.00; 3× 31,446.00; margin shown apart from markup | — |
| T6 | Two batches | same fabric at two prices | both batches kept; stock = sum; costs unchanged; withdrawal names its batch (FIFO when unnamed) | over-withdrawal refused |
| T7 | Remnant | withdraw, record remnant | stock rises only within the batch; no new purchase | — |
| R8 | Replay | the same event id applied twice | applied once | — |
| R14 | Override | quantity or cost overridden | used, with the note kept | an override without a note is refused |
| U1 | Unit mismatch | grams consumed from a yard material | refused with a message | error thrown |

</frozen-after-approval>

## Code Map

- `js/studio/` -- new folder, loaded on demand (never in the app shell, `sw.js` ASSETS). Nothing existing changes.
- `js/calc.js` `fmt` -- inch fractions, not money; do not reuse for PHP.
- `js/offline.js` OFFLINE_FILES -- add the new modules (story 10.8 pattern) once views exist; not in this slice.
- `tests/*.test.mjs` -- node:test style (see `tests/specs-10-8.test.mjs`); c8 needs 100% lines and functions for `js/**`.

## Tasks & Acceptance

**Execution:**
- [x] `js/studio/money.js` -- Rational over BigInt: from decimal strings and integers, add, sub, mul, div, cmp, `php(r)` → "₱19,001.25" (half up), `centavos(r)`, `pct(n)` -- exact money (G6)
- [x] `js/studio/units.js` -- unit table: length (in, yd, cm, m), mass (g, kg), count (piece, spool); `factor(from, to)` exact; a material's purchase unit as quantity × unit (e.g. 100 g); refuses different dimensions -- §1E/F
- [x] `js/studio/costing.js` -- `materialLine` (partial or whole unit, override with note), `laborTotal`, `priceMethods` (the three, breakdowns, markup and margin), defaults (15/10/25, ×2.5, ×3), `DEFAULT_RATES` (§1I) -- §1I/J
- [x] `js/studio/inventory.js` -- `applyEvents(events)` → batches and stock: purchase, withdrawal (named batch or FIFO), remnant, wastage or damage, adjustment with note; idempotent by id; `lowStock(materials, stock)`; `valuation` -- §1G
- [x] `tests/studio-core.test.mjs` -- T1–T7, R8, R14, U1, plus rounding and the error paths, to 100% lines and functions

**Acceptance Criteria:**
- WHEN the source's tests 1–7 are run, the system shall give exactly the source's figures.
- WHEN any money value is shown, the system shall format it as PHP with two decimals, half up.

## Implementation Notes

- Implemented directly (no subagent, as asked). Wastage: recorded only, unless `fromStock` (damage in storage) takes it out of stock. Three test expectations of mine were corrected after checking by hand (markup 31.54%, margin 23.98%; 1 m ÷ 1 yd = 1250/1143); the code was right.

## Plan Change Log

## Review Triage Log

## Design Notes

A Rational is `{ n: bigint, d: bigint }`, normalised (d > 0, gcd 1) and frozen. Decimal strings are parsed exactly ("0.15" → 3/20). Display: centavos = round_half_up(n × 100 / d).
```js
const per = div(R(250), R(36));        // ₱/inch
php(mul(per, R(45)))                    // "₱312.50"
php(mul(mul(per, R(45)), R('1.15')))    // "₱359.38"
```
Cost-plus: production = MSV + labor + OH + other; profit = production × p; price = production + profit. Multiplier m: price = MSV + labor × m + other (+ OH only if `overheadOnMultiplier`). Margin = profit ÷ price, shown beside markup.

## Verification

**Commands:**
- `node --test tests/studio-core.test.mjs` -- expected: all pass
- `npx eslint js/studio tests/studio-core.test.mjs` -- expected: clean
- `npx c8 --include 'js/studio/**' --check-coverage --lines 100 --functions 100 node --test tests/studio-core.test.mjs` -- expected: 100%
