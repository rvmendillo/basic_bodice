# Story 11.0: TDR Studio — atelier management and accounting

Status: built (1.55.0), except the three lines at the end of `_bmad-output/story-11-0-check-1-55.md`
Source: "TDR Studio — Complete Software Development & Programmer Handover Specification", version 1.1 (Revised Development Roadmap), sent by the owner on 27 Dec 2026. The source document is not kept in the repository; its requirements are transcribed below.

## Story
As the owner of TDR Atelier, I want the atelier run from this app: clients and measurements, designs, materials and suppliers, stock in purchase batches, labor rates, garment costing with three pricing methods, quotations, orders and production, fittings, payments and accounting. Each of my staff should see only what their role allows. That way, I run the business from the first consultation to delivery, on iPad, iPhone and desktop, online or offline.

## Decisions (owner, 27 Dec 2026)
- **Scope:** all four phases, built in slices in the spec's order. The Phase 1 MVP comes first.
- **Platform:** the PWA only; no native iOS (owner, 27 Dec).
- **Placement:** a Studio view in this app, next to the Dressmaker and Designer layouts. Clients and measurements are shared with drafting.
- **Data:** kept encrypted on each device and synced between approved devices through this repository, sealed like the class notes. It works offline, syncs when online, and handles conflicts.
- **Roles:** the app's existing users (app lock, Who's sewing) each get a role set by the owner.
- **Basics:** currency PHP (₱); units inches and centimetres; iPad first, also iPhone and desktop; owner/admin first, more users later.

## Requirements (from the source, by phase)

### General
- **G1 Devices:** iPad first, iPhone, desktop browser. Touch-friendly, readable, responsive, simple for a non-technical owner.
- **G2 Offline:** view clients, measurements and materials; calculate costs; prepare quotations; record work in progress. Changes are saved locally until they can sync. The app shows whether each change is saved here only or synced. It never assumes background sync on iOS. Conflicts are handled safely. Storage of photos and PDFs is managed.
- **G3 Data protection:**
  - secure login and owner/admin access;
  - protected client data and measurements;
  - regular backup, manual backup and restore, data export;
  - protection against accidental deletion;
  - an audit record of important financial and inventory transactions.
- **G4 Data model:** structured records, related, never one large unstructured document. Clients, measurements, designs, materials, suppliers, purchases, inventory batches, labor activities, cost calculations, quotations, orders, production records, payments, expenses, accounting entries.
- **G5 Integrity:**
  - no duplicate payments and no duplicate stock deductions;
  - history kept and important changes recorded;
  - quantities and prices validated;
  - sync conflicts handled;
  - export and recovery from backup.
- **G6 Money:**
  - PHP by default; decimal arithmetic with full internal precision (integer centavos and exact fractions, never binary floats for money);
  - consistent rounding of displayed prices;
  - actual cost, markup, selling price and profit always kept distinct.
- **G7 Files:** client reference photos, design sketches, garment photos, fitting records, quotation PDFs, purchase documents. All encrypted, within storage limits, and included in backups.

### Phase 1: Atelier foundation and costing (highest priority)
- **1A Dashboard:** active clients, current quotations, pending approvals, active projects, materials running low, recent purchases, outstanding balances.
- **1B Clients:**
  - fields: ID, full name, contact number, email, address (optional), date created, notes, design preferences;
  - linked: previous projects, measurement history.
- **1C Measurements:**
  - inches and cm;
  - upper body: bust, high bust, underbust, waist, shoulder width, shoulder to bust, shoulder to waist, back width, front width, armhole depth, neck, sleeve length, upper arm, wrist;
  - lower body: high hip, full hip, waist to hip, waist to knee, waist to floor, crotch depth, inseam, outseam, thigh, knee, hem;
  - custom fields allowed;
  - each set is dated; history kept and never overwritten; linked to the client and order;
  - mapped to the drafting measurements where the same.
- **1D Design library:**
  - fields: name, category, sketches and reference photos, description, fabric suggestions, colour, silhouette, neckline, sleeve type, skirt type, embellishment, construction notes, estimated production time;
  - categories: evening gowns, cocktail dresses, bridal and entourage, formal wear, corsetry, menswear, casual wear, custom projects.
- **1E Materials:**
  - unlimited materials;
  - fabric categories: chiffon, organza, duchess satin, silk charmeuse, crepe, tulle, mesh, lace, lining, coutil, gina, other;
  - trim and accessory categories: zippers, buttons, eyelets, hooks, boning, horsehair braid, elastic, bias tape, thread, beads, pearls, rhinestones, sequins, embroidery appliqués, other;
  - each material: ID, name, category, description, colour, supplier, purchase unit, purchase price, consumption unit, fabric width (if any), stock, material markup %, reorder level, notes;
  - the purchase unit and the consumption unit differ (for example yard and inch; piece and piece or inch; 100 g and gram; spool and estimated use).
- **1F Costing and unit conversion:** the cost of the quantity actually used.
  - Fabric width and length are recorded separately.
  - An actual quantity can be entered for complex layouts.
  - Partial and whole-unit consumption are both supported.
  - Worked examples (acceptance): see Tests 1–3 below.
- **1G Inventory:**
  - batches: name, colour, width, quantity bought, quantity left, date, supplier, price, batch or lot, storage location, usability;
  - the same fabric bought at different prices stays as separate batches;
  - the batch used for a garment is recorded; remnants tracked; damaged or unusable stock recorded;
  - low-stock alert; no duplicate deduction;
  - a clear valuation method: batch cost, specific identification when the batch is known, else FIFO. Historical costs are never rewritten.
- **1H Suppliers:** name, contact, address, materials supplied, purchase history, prices, notes.
- **1I Labor:**
  - editable activities and hourly rates (₱):
    - design development 350, pattern drafting 300, draping 350, toile/mock-up 250;
    - cutting and preparation 200, garment construction 250, corsetry and structural work 350;
    - hand embellishment 350, fitting and adjustments 250, finishing and pressing 200;
  - add activities; partial hours; special activities; per-garment rates;
  - hours × rate = cost.
- **1J Costing calculator:** three separate methods, compared side by side before quoting.
  - **Cost-plus:** material selling value + labor + overhead + other direct costs = production cost; production cost + profit markup = price. Defaults: material markup 15%, overhead 10% of labor, profit markup 25% of production cost.
  - **2.5× labor:** material selling value + labor × 2.5 + other direct costs.
  - **3× labor:** material selling value + labor × 3 + other direct costs.
  - Rules:
    - no cost-plus markup on a multiplier price;
    - no overhead on a multiplier price unless the owner configures it;
    - the material markup is applied once;
    - the multiplier applies to labor only;
    - percentages and multipliers are editable;
    - the breakdown is shown;
    - the chosen method is saved with the quotation;
    - markup on cost is not margin on price (both shown).
- **1K Quotation:**
  - a professional PDF with: TDR Atelier branding, number, date, client, garment description, design reference, final price, included services, fittings included, payment terms, estimated completion, validity, terms and conditions;
  - never shown on the client PDF: supplier prices, internal material costs, labor rates, profit, internal notes;
  - revisions keep earlier versions;
  - defaults: payment 50% deposit, 30% during production, 20% before release; two fittings. Both editable per project.
- **1L Phase 1 done:** the owner can do each of Phase 1's 13 tasks:
  1. register a client;
  2. record measurements;
  3. save a design;
  4. add materials;
  5. record purchases;
  6. calculate consumption;
  7. track stock;
  8. enter labor;
  9. cost with three methods;
  10. compare;
  11. generate a quotation;
  12. work offline;
  13. back up and restore.

### Phase 2: Orders and production
- **2A Orders:**
  - an approved quotation becomes an order;
  - fields: number, client, garment, quotation, final price, deposit status, delivery date, measurements, design references, construction notes, production status.
- **2B Production stages** (customisable):
  1. design approval;
  2. pattern drafting (linked to this app's drafting);
  3. toile;
  4. fitting;
  5. pattern adjustment;
  6. fabric cutting;
  7. construction;
  8. embellishment;
  9. final fitting;
  10. finishing;
  11. quality inspection;
  12. ready for release;
  13. delivered.
- **2C Material withdrawal:** material, quantity issued, batch, actual consumption, usable remnants, wastage or damage. Deducted exactly once.
- **2D Fittings:** date, client, order, notes, adjustments, photos, next appointment.
- **2E Quality control checklist:** fit, seams, zipper, lining, hem, embellishment security, finishing, pressing, final appearance.
- **2F Actual costing:** estimated against actual material, labor, overhead and extra expenses; the original quotation; the final result. Profitability by garment type.

### Phase 3: Financial management and accounting
- **3A Payments:**
  - methods: cash, bank transfer, GCash, Maya, others the owner adds;
  - linked to the client and order;
  - fields: date, amount, method, reference, order, notes;
  - partial payments allowed.
- **3B Receivables:** client, order, total, paid, balance, due date, status.
- **3C Payables:** supplier, invoice or reference, owed, due date, paid, balance, status.
- **3D Expenses:**
  - categories: rent, electricity, water, internet, transport, packaging, machine maintenance, equipment, marketing, office supplies, other.
- **3E Accounting:**
  - chart of accounts; general journal with double entry; general ledger;
  - cash and bank; receivables, payables, inventory;
  - income and expenses; financial statements.
- **3F Reports:**
  1. income statement;
  2. balance sheet;
  3. cash flow;
  4. sales;
  5. expenses;
  6. receivables;
  7. payables;
  8. inventory valuation;
  9. profitability by garment or order.
- **3G Compliance notes, shown in the app:**
  - The accounting design is to be reviewed by a qualified Philippine accountant before it is relied on for tax or regulatory reporting.
  - A quotation, payment record or ordinary receipt is not a BIR-compliant sales invoice.

### Phase 4: Growth
- **4A Analytics:** monthly sales and expenses, gross profit, receivables, best-selling categories, most-used fabrics, production performance, client repeat rate.
- **4B Supplier comparison:** prices, quality notes, reliability, history, availability.
- **4C Customer relationships:** history, previous designs and measurements, preferred colours, important dates, repeat clients.
- **4D Marketing:** campaigns, social content planning, inquiries, offers, performance.
- **4E Facebook Messenger (later):**
  - inquiries, prospects linked to clients, appointment reminders, order updates, quotation notices;
  - depends on Meta's APIs, permissions and costs.
  - Until then: share-sheet messages, no API.
- **4F Roles:** owner/admin (full access), designer, pattern maker, seamstress, production assistant, accounting staff. Each has appropriate permissions (matrix in the OpenSpec design).

### Costing and inventory rules (all phases)
1. Keep purchase prices separate from selling values.
2. Apply the material markup once.
3. Record width separately from length.
4. Support partial and whole-unit consumption.
5. Keep batches separate.
6. Track remnants.
7. Record wastage clearly.
8. Never charge the same wastage twice.
9. Keep labor activities and rates editable.
10. Keep the three methods separate.
11. Keep historical quotations and their calculations.
12. Keep historical purchase costs.
13. An old quotation never changes when a material price changes.
14. The owner can override a calculated quantity or cost, with a note.

## Acceptance tests (the source's, exact)
1. **Chiffon:** ₱250 a yard, 60" wide, 45" used. Cost ₱312.50; with 15% markup, ₱359.38.
2. **Zipper:** ₱60, 24", 20" used. Partial ₱50; whole unit ₱60.
3. **Beads:** ₱180 for 100 g, 15 g used. ₱27.
4. **Labor:** design 2 h × 350, pattern 5 × 300, toile 4 × 250, cutting 3 × 200, construction 15 × 250, finishing 5 × 200. Total 34 h, ₱8,550.
5. **Methods:** material ₱5,040, markup 15%, labor ₱8,550, overhead 10%, profit 25%.
   - Cost-plus ₱19,001.25: material selling value 5,796; overhead 855; production 15,201; profit 3,800.25.
   - 2.5× ₱27,171.00.
   - 3× ₱31,446.00.
6. **Batches:** the same fabric bought twice at different prices. Both purchases stay visible, the stock is correct, the historical costs are unchanged, and the batch consumed is known.
7. **Remnants:** a remnant is not counted as new purchased stock.
8. **Quotation:** client details and price correct; internal costs and rates hidden; the PDF is readable on iPhone, iPad and desktop; it can be retrieved later.
9. **Offline:** records open offline; changes are saved locally; on reconnect, sync loses and duplicates nothing.
10. **Backup:** back up, restore in a test profile; clients, materials, stock, costing and quotations are intact.

## Documentation (source §8)
In `docs/studio/`:
- the database structure;
- setup;
- backup and restore;
- hosting (GitHub Pages);
- third-party services and costs (none required; GitHub free);
- user instructions;
- decision record (`docs/decisions.md`).

The owner keeps access to the source code (the repository), the admin account (the owner role) and the data (exports).

## Slices (build order)
- **11.1 Foundation:**
  - the Studio view and navigation;
  - the encrypted record store (one record per entity, versioned, with an audit log);
  - money and units modules;
  - roles and permissions;
  - sync through the repository, with conflict handling;
  - backup, restore and export.
- **11.2** Phase 1: clients, measurements, designs, materials, suppliers, inventory batches, labor, costing calculator, quotation PDF, dashboard.
- **11.3** Phase 2: orders, production stages, withdrawals, fittings, QC, actual costing.
- **11.4** Phase 3: payments, AR/AP, expenses, double-entry accounting, the 9 reports.
- **11.5** Phase 4: analytics, supplier comparison, CRM, marketing, Messenger (share-sheet now; API later).
- No native iOS work: the Studio is in the PWA only (owner, 27 Dec: "skip native ipa all goes to pwa"). On iPad and iPhone it runs from the Home Screen.

## Appendix A — Client Quotation Output Sample (owner, 27 Dec 2026)
The owner's sample (a made-up client) defines the client quotation. The file itself is not kept in the repository; its layout and content are transcribed here.

**Layout:**
- **Header:**
  - "TDR ATELIER" (serif, rose, centred), with the tagline "CUSTOM COUTURE • MADE WITH CARE";
  - "QUOTATION";
  - quotation no. (e.g. TDR-2027-001).
- **Prepared for:** the client's name and contact. Beside it: the quotation date and "Valid until" (e.g. 10 days).
- **Garment details:**
  - a design photo or sketch box (left);
  - the garment's name in capitals, then silhouette, neckline, fabric, details, length and "Includes".
- **Price summary:** "Garment design and construction", "Additional services", and **TOTAL QUOTATION**, highlighted.
- **Payment schedule** (a table):
  - 50% Reservation / deposit;
  - 30% During production;
  - 20% Before release.
  - Amounts to the centavo (e.g. 27,171.00 → 13,585.50 / 8,151.30 / 5,434.20).
- **Inclusions** (bullets): e.g. two fitting sessions; standard alterations within the approved design; final inspection and pressing.
- **Terms and conditions** (bullets):
  - production begins on confirmation and the deposit;
  - design changes may incur charges;
  - the completion date is confirmed on approval;
  - the final balance is settled before release.
- **Footer:** "Thank you for choosing TDR Atelier." "We look forward to creating something beautiful for you."

**The peso sign:** the sample's font shows "■" in place of ₱. The app must print ₱ correctly, as a drawn glyph or a font that has it, never a missing-glyph box.

**Quotation features (owner's recommendation):**
1. Generate a quotation automatically from the approved garment costing.
2. Add or remove services and inclusions.
3. Insert a garment reference photograph or sketch.
4. Calculate deposits and balances automatically.
5. Generate a PDF with TDR Atelier branding (as above).
6. Edit before sending.
7. Save quotation versions and approval status.
8. Convert an approved quotation into a production order.
9. Print, email or share through Messenger (the share sheet; no Messenger API).

**Rule:** the client sees only the final price and what is included. Never what was paid for fabric, the hours worked, the rates or the profit.
