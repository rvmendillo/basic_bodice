# Story 11.4: Delete anything, with a log that keeps everything

Status: done (1.56.0, live 2 January 2027)
Parent: story 11.0 (G3, G5), after story 11.2

## Story
As the owner of TDR Atelier, I want to delete anything in the Studio. I also want a permanent trail of every action, so that nothing can disappear without my seeing who did it, when, and what it was.

The user asked (1 January 2027): "allow delete option in everything in studio but keep a permanent audit trail of all actions". The plan they approved changes the rule "archive, not delete" (constitution VII).

## Today
- Records are archived or cancelled. Nothing can be deleted.
- Each device logs every change (when, who, which record, which action), but not what was changed. No page shows it, it stays on that device, and a backup does not have it.

## Acceptance Criteria
### Delete and Void
1. Every kind of record a person may change, they may delete: clients, measurements, designs, materials, purchases and other stock moves, suppliers, costings, quotations, orders, fittings, quality checks, hours, payments, expenses, bills, payments of bills, journal entries, receipts, posts, inquiries, campaigns, labor activities, payment methods.
2. A deleted record leaves every list, every total, the stock, the books and the exports, as if it had never been recorded. Undo is offered at once.
3. When other records belong to it, the app says which, with their number, and asks: delete them too, keep them, or stop. Where keeping makes no sense (the versions of a quotation), they go with it, and the app says so.
4. Something that would make the stock negative is refused, with what stands in the way. Deleting what stands in the way is offered together with it.
5. **Void**, as in QuickBooks, for payments, expenses, bills, payments of bills, stock moves, orders and journal entries: it stays in the list at ₱0.00 with the day and the reason, and the books take it back on that day. This is today's Cancel under its accounting name.
6. Archive stays for what is only out of use (a client who moved away, a material no longer bought).
7. Devices on 1.55 and before treat a deleted record as archived. Money records they show as cancelled.
### The log
8. Every action is logged in the same step as the change itself: who (person and role), on which device, when, what was done to which record (by its name, not its id), each field before and after, and why, when a reason was given. Photos and documents only as "changed".
9. Also logged: a document sent, printed or saved; an export; a backup saved or restored; a role given or changed; a device let in or taken out; the Studio opened by a person.
10. Nobody can change or delete an entry in the app, the owner included. Each entry carries the fingerprint of the one before it on that device, so a missing or changed entry shows.
11. Every device keeps a full copy of the part its role may read. What is missing or changed on GitHub is put back from the devices.
12. The page **Audit log** (owner and accounting): newest first, filters by person, kind of record, action and period, and a search. An entry opens with its before and after. From a deleted record: **Bring it back**.
13. What was logged before 1.56.0 is taken over as it is.
14. The log is in the backup, and in "everything as JSON".

## Dev Notes
- A deleted record is stored as `archived: true` with `deleted: { at, by, role, why }`, so that it counts for nothing in older versions either; their lists of payments, expenses and stock, which also have cancelled records, show it as cancelled.
- The log uses the store the record is written in, so both are written in one transaction or not at all.
- Entries are sealed in the record's own scope: a role without money never receives the entries about money.
- Names, clients and amounts in tests are made up.
