# Story 11.5: The Dressmaker's data at work in the Studio

Status: done (1.56.0, live 2 January 2027)
Parent: story 11.0 (1C, 1J, 1K, 2A), after story 11.2

## Story
As the owner of TDR Atelier, I want what I already have in the Dressmaker to be used in the Studio, so that I never type a measurement, a style or a fabric twice.

The user asked (1 January 2027): "use client data from dressmaker to be reusable in studio", and (2 January): "clients measurements should be prefilled only from dressmaker view"; asked where they should be typed, they chose: only in the Dressmaker.

## Today
Names, and bust, waist and hip, go both ways. The other ten drafting measurements, the measurements of a style, the garment and its style, the next fitting, the notes and the materials of a spec sheet stay in the Dressmaker.

## Acceptance Criteria
1. All of a client's measurements are typed in the Dressmaker, and nowhere else. The Studio shows them with their days, and leads there and back. The ones the drafting does not ask for (neck, wrist, inseam, and any of one's own) are in the Dressmaker under **More measurements**; what was typed in the Studio before is there. The same measurement of the body is one on both sides, whatever each calls it (waist-hip level and waist to hip, riser and crotch depth, waist to knee). One whose definition differs is never taken for another: front waist length is not shoulder to waist, a length that a style is made to (a sleeve's, to the floor) is not the body's, and a children's style has the child's own.
   A value that a new client only begins with (the class's Size 8) is in grey and is never taken for the client's, until somebody types it.
2. The client's page in the Studio shows what they have in the Dressmaker: garment and style with its drawing, how far the draft is, the next fitting and the notes. Each opens its place.
3. A new costing, quotation or order for a client offers **From the draft**: the garment's name and style, and the fabric it needs, worked out from the drafted pieces at the width of the fabric chosen. What is typed afterwards stays.
4. The materials typed in the Designer's spec sheet are offered as a list to check when a costing is made.
5. The next fitting is one date: set in the Dressmaker or in an order, it shows in both.
6. Everything works without a connection, and nothing is taken over silently: the person sees what came from where.

## Dev Notes
- `js/calc.js` `FIELDS` (13, in inches), `STYLE_KEYS` per style (children's in cm), `js/cutting.js` `cuttingList`, `layOut`, `yardage`.
- `js/studio/people.js` keeps the links; `DRAFT_KEYS` has three today.
