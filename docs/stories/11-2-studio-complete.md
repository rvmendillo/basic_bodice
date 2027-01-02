# Story 11.2: The Studio complete, on screens that lose nothing

Status: done (1.55.0, live 2 January 2027)
Parent: story 11.0 (all phases), after story 11.1

## Story
As the owner of TDR Atelier, I want everything my specification asks for to be there: a design library, materials and suppliers I can change, my own rates and payment methods, dates I can set, books I can read, and exports of everything. I want screens that show my lists first, and that never lose what I was typing.

The user asked: "finish all specs", "finish unbuilt items", "show progress of unfinished items in specs", "also maybe improve the ui and ux as a whole" (answer: "Audit then fix"), "i want cleaner ui for approved devices the options are cluttered", and on 28 December "make studio screens easier to navigate".

## Cause
Story 11.0 was checked line by line against the app (27 Dec 2026). Phases 1 to 4 were there in outline, with these gaps:
- **Clients and designs:** a design needed a client and had three fields of the thirteen. A measurement set could not be dated or linked to an order.
- **Costing:** one markup for all materials (the first one's). Rates and multipliers were fixed. No breakdown, no override with a note, and a costing could not be kept without a quotation.
- **Stock:** a material could not be changed. Batches had no place, usability or document. Suppliers had no address and no history.
- **Orders:** no measurement set, deposit status, estimated completion or messages for the share sheet. Overhead and extra expenses were missing from the actual cost.
- **Money:** no way to put a wrong payment right. No dates, due dates, own payment methods, periods, ledger or chart of accounts on screen, and no way to enter money the owner puts in.
- **Growth:** no plan of posts.
- **Data:** three tables could be exported, not all. The automatic backups left the Studio out.
- **Screens:** every form stood open above its list. Recording one thing drew the whole tab again, and what was half typed elsewhere was gone. Two revisions of one quotation, made offline on two devices, kept only the later.
- **Finding one's way:** a page was up to seven phone screens long. Back went to a list, not to where the person came from, and scrolled away with the page. There was no search across the Studio, and a form could be reached only by knowing its tab.

## Acceptance Criteria
### Screens
1. On every tab the lists come first. A form is closed under an "Add…" row and opens in place. Saving closes it, and the new thing is in its list.
2. Recording one thing, or a sync, never clears what is half typed elsewhere on the tab.
3. The keyboard's Go presses the form's button. A list longer than eight can be searched, and shows twenty at a time.
4. The Studio has a tour and its own Help.
### Today
5. By name: materials at their reorder level, fittings and deliveries of the next 14 days and late ones, balances that are late, and the latest purchases. Each opens the place it is about.
### Clients and designs
6. A measurement set has a date (today unless changed) and, when given, its order. Sets are kept; one taken by mistake can be put away and brought back.
7. The design library holds designs with or without a client, with every field of §1D and several photos. It can be searched and filtered by category. A design's details can be taken into a quotation.
### Costing and stock
8. A material opens to all its fields (§1E), its batches and its moves. Its purchase unit stays as it is once something was bought. A batch keeps its place, usability, lot, supplier and a photo of its receipt.
9. A supplier opens to its contact, address, what it supplies, rating and notes, with its purchase history.
10. Labor activities and rates can be changed, added and put away. A garment's own rate can be typed in its costing. Hours already logged keep their rate.
11. The markup, overhead, profit and multipliers can be changed, and whether a multiplier price carries overhead. Each material has its own markup.
12. A costing shows how each price is made up. A quantity or a cost can be replaced, with a note that says why. A costing can be kept, opened again and quoted.
### Quotations and orders
13. Each version of a quotation is a record of its own: revisions made on two devices are both kept. Quotations from before are read as they are.
14. A quotation says its estimated completion and the fittings included (two unless changed).
15. An order shows its price, deposit and balance (to roles with money), its quotation, measurement set, design, delivery date and estimated completion. Two orders made from one quotation are pointed out. An order can be assigned to people, and each of them sees it on Today.
16. The actual cost has material, labor, overhead and the order's own extra expenses, against the estimate and the price.
17. An appointment reminder and an order update can be prepared for the share sheet. Nothing is sent by itself.
### Money
18. A payment, expense or bill has a date that can be chosen, and can be changed or cancelled. A cancelled one is kept in the history and no longer counts. A payment of more than the balance asks first.
19. The owner's own payment methods can be added. A receivable says when it is due and whether it is late.
20. The statements are for a period: this or last month, quarter or year, or all. The journal, the ledger of each account and the chart of accounts can be read on screen. Money that the owner puts in or takes out, and other journal entries, can be recorded; each balances.
21. Materials used are posted on the day they were used, so a month that is over does not change.
### Growth
22. Posts can be planned: date, channel, text, campaign, and whether each is an idea, ready or posted.
### Data
23. Every table can be saved as CSV, and everything as one JSON file.
24. (Moved to 1.56.0, where each device gets an encrypted copy of its own.) The automatic backups with Face ID include the Studio, and restore it.
25. `docs/studio/` has what the source's §8 asks: the data structure, set-up, backup and restore, hosting, services and their costs, and instructions.
### Screens checked
26. Every screen of the app was looked at on iPhone and iPad, portrait and landscape, light and dark. What was found is in `_bmad-output/ui-audit-1-55.md`, and is fixed.
27. Approved devices: each row has the name, the owner and the role. Each device has a page of its own with three groups: Way in, Studio role and safety code, Remove.

### Finding one's way
28. What is opened from anywhere opens as a page over the tab on screen, and Back goes to what it was opened from. Back is always in reach at the top, with the name of the place it goes to. A swipe from the edge of the screen, or Android's Back, does the same and does not close the app.
29. Find is on every tab. It finds clients, designs, costings, materials, suppliers, orders and quotations by any word that is known of them, and the Studio's own places by the words people use ("backup", "rates", "journal"). With nothing typed it offers what was opened last.
30. Add (+) is on every tab: every form of the person's role in one place, the ones for what is open first. After saving, the person is back where they were.
31. No page of a record is longer than two phone screens before something is opened in it. An order is one page of rows, each with its state ("next Dec 30", "₱4,828.50 left"), and each opens its part.
32. A row with › goes to another page; a row with ⌄ opens in place. This holds everywhere in the Studio.
33. What is set once (rates, how prices are worked out, ways people pay, stages, devices, people, backup) is in one place: Settings, at the end of Today. No tab has more than three parts.
34. Tapping the tab that is on screen goes back to its list, and a second tap to the top.

## Dev Notes
- Constitution VII: money exact, history never rewritten, records sealed by scope. A receipt's photo shows prices, so it is a finance record.
- Records from 1.53 and 1.54 are read as they are. A device still on 1.54 sets records it does not know aside, and reads them after it updates (built in 1.54).
- All names, clients and amounts in tests and demos are made up.
