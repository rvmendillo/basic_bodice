# Proposal

## Why
Story 11.5. The owner asked to "use client data from dressmaker to be reusable in studio". Names and bust, waist and hip go both ways since 1.54. The other drafting measurements, the garment and its style, the next fitting, the notes and the materials of a spec sheet stay in the Dressmaker, and are typed a second time in the Studio.

## What Changes
- **Measured in one place.** All of a client's measurements are typed in the Dressmaker, and stand in the client's dated sets in the Studio, each under its own name. The ones that only the Studio had (neck, wrist, inseam and others, and one's own) are in the Dressmaker under More measurements; what was typed in the Studio before is there too. Asked by the owner on 2 January 2027: "clients measurements should be prefilled only from dressmaker view", and chosen: only in the Dressmaker.
- **BREAKING:** the Studio has no form for measurements any more. It leads to the client in the Dressmaker, and back.
- A value that a draft only begins with is in grey and is nobody's, until it is typed.
- The client's page shows what they have in the Dressmaker on this device: garment and style with its drawing, how far it is, the fabric it needs, the notes, the spec sheet's materials. Each row opens its place.
- A costing offers it: the garment's name, the spec sheet's materials to tick off, and under each fabric how much of it the draft needs at its width. A quotation offers the name; taking fabric from stock for an order offers the amount. It is offered, never filled in.
- The next fitting is one day, whether it is arranged for the client in the Dressmaker or in an order.
- **Fixed:** the Cut tab could say that a wider fabric needs more length than a narrower one. Its layout is now the shortest of several, so it also asks for less fabric in one layout of ten.

Constitution: VII (records sealed, made-up data), III (what the notes leave open: a length a style is made to is no measurement of the body), IV (phone, offline), II (tests).

## Capabilities

### Modified Capabilities
- `studio-atelier`: clients and their measurements, one list of clients, and what the client's page shows.
- `studio-costing`: what a costing offers from the draft.
- `measurements`: more measurements, and what nobody measured yet.

## Impact
- New `js/measures.js` (what an atelier measures), `js/studio/drafting.js` (a profile's measurements in the Studio's terms), `drafted.js` (a draft worked out), `draft-ui.js`, `fittings.js`; `people.js`, `clients-ui.js`, `costing-ui.js`, `quotes-ui.js`, `orders-ui.js`, `stock-ui.js`, `today-ui.js`; `js/cutting.js`, `js/draw.js`, `js/profiles.js`, `js/app.js`.
- A profile gets `body` (the other measurements) and `taken` (which ones were typed). Measurement sets get more keys, and a client a field `fitting`. Devices on 1.55 and before keep them and do not show them.
