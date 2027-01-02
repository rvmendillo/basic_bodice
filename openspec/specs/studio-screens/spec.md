# studio-screens Specification

## Purpose

How the TDR Studio's screens behave: lists first, forms on pages of their own, nothing half typed lost, pages that lead back to where one came from, and a way to find, to add and to learn.

## Requirements

### Requirement: Lists first, forms apart
Every Studio tab SHALL show its lists first. A row SHALL name what is added or changed, and SHALL open its form as a page, or in place for one or two fields. When it is saved it SHALL close, and the person SHALL be back where they were, or on what was added. The keyboard's Go SHALL save the form. What is wrong with a field SHALL be said at the form, with the focus on that field.

#### Scenario: Add a client
- **WHEN** the owner taps "Add a client", types a name and presses Go
- **THEN** the client's page is shown, and Back leads to the list with the client in it

#### Scenario: A wrong amount
- **WHEN** a payment is saved with a word as its amount
- **THEN** nothing is recorded, the form says what is wrong, and the amount field has the focus

### Requirement: Nothing half typed is lost
A form that is half typed SHALL stay as it is when something else is recorded on the tab, when a sync brings records from another device, and when the person opens another record, part or tab and comes back.

#### Scenario: Two forms at once
- **WHEN** a payment form is half typed, the person goes back, records an expense, and opens the payment form again
- **THEN** it still holds what was typed, says so, and offers to start over; meanwhile the lists look as always

#### Scenario: A sync while typing
- **WHEN** a sync brings a new client while the person types in a form
- **THEN** the form keeps its text and its focus

### Requirement: Long lists
A list of more than eight SHALL offer a search over what its rows say, and SHALL show twenty rows at a time.

#### Scenario: Find a client
- **WHEN** there are thirty clients and the owner types part of a name
- **THEN** only the clients that match are shown

### Requirement: Pages and the way back
What is opened from anywhere SHALL open as a page over the tab that is on screen. Back SHALL go to what the page was opened from, at the same place in it, SHALL name it, and SHALL stay in reach while the page is scrolled. A swipe from the edge of the screen, or the phone's own Back, SHALL do the same. On a screen at least 900 px wide the tab's list and the page SHALL stand side by side, except in the layout for owner and accounting, whose lists are tables.

#### Scenario: Back to the list
- **WHEN** a client far down the list is opened on a phone and closed again
- **THEN** the list is where it was

#### Scenario: From Today to an order, its client, and back
- **WHEN** the owner opens an order from Today, then its client, and goes back twice
- **THEN** the order is shown first, and then Today

#### Scenario: Android's Back
- **WHEN** an order is open and the phone's Back is pressed
- **THEN** the order closes and the app stays open

#### Scenario: The tab tapped again
- **WHEN** a page is open and the tab on screen is tapped
- **THEN** the tab's list is shown

### Requirement: Short pages
Every page SHALL say under its title what it is about: whose measurements, which order, which batch. The page of a record SHALL say what matters now, and SHALL offer its parts as rows with their state, each opening a page of its own. A row that goes to a page SHALL be marked with ›, and one that opens in place with ⌄. No tab SHALL have more than three parts, except Atelier, which has five. What is set once SHALL be in one place, Settings.

#### Scenario: An order at a glance
- **WHEN** the owner opens an order with a balance and a fitting in two days
- **THEN** its rows say what is left to pay and when the fitting is, and a tap opens the payments or the fittings

### Requirement: Find and Add on every tab
Find SHALL look for clients, designs, costings, materials, suppliers, orders, quotations, people who asked and campaigns by any word known of them, and for the Studio's places by the words people use, and SHALL show only what the person's role may open. Add SHALL offer every form of the person's role, those for the record that is open first. After something was added the person SHALL be back where they were, or on what they added.

#### Scenario: Find by a number
- **WHEN** the owner types "004" in Find
- **THEN** the order and the quotation with that number are offered, and a tap opens them

#### Scenario: Find a place
- **WHEN** the owner types "backup"
- **THEN** the place where a backup is saved is offered

#### Scenario: Add a payment while an order is open
- **WHEN** an order is open and the owner taps Add
- **THEN** the forms for that order come first, and after a payment is recorded the order is shown again

#### Scenario: A role without money
- **WHEN** a seamstress types a material's or a quotation's name in Find
- **THEN** nothing of it is offered

### Requirement: The Studio explained
The Studio SHALL have its own guided tour and its own part of Help.

#### Scenario: First time in the Studio
- **WHEN** the owner starts the tour in the Studio layout
- **THEN** it shows the Studio's tabs and what each is for

### Requirement: The place and the tap are kept
A screen that is drawn again, by a sync or because something was recorded, SHALL stay where it was scrolled. A tap on a button SHALL count also right after typing, when what was typed changes what the screen says. A message SHALL let taps through to what is under it, and SHALL show over a sheet that is open. This SHALL hold in Safari and in Chrome.

#### Scenario: A sync while reading
- **WHEN** an order's page is scrolled halfway on an iPhone and a sync brings changes
- **THEN** the page shows them and is still scrolled halfway

#### Scenario: Quote right after typing
- **WHEN** the owner types the garment's name in a costing and taps "Quote at ₱…" without leaving the field first
- **THEN** the quotation is made, or the form says what is missing and keeps saying it

### Requirement: Deleting asks once, and can be taken back
Each record's page SHALL end with its deleting, for whoever may change it. Deleting SHALL open a page that names the record, what goes with it and what stays, with a field for the reason. After it one is back where the record was opened from, with Undo in the message. A list of what was deleted SHALL be found by its name and from the Audit log, and each SHALL have **Bring it back**.

#### Scenario: Taken back at once
- **WHEN** the person taps Undo after deleting an order
- **THEN** the order is there again with everything that went with it, and the screen is where it was

#### Scenario: A page about something deleted
- **WHEN** a record is deleted on another device while its page is open here
- **THEN** the page closes, and no row leads to it any more

### Requirement: The last tap wins
When another tab is tapped while the Studio still opens one, the last SHALL be shown and SHALL answer taps. Leaving the Studio SHALL end an opening under way. Opening a tab SHALL NOT wait for the log.
#### Scenario: Two tabs in a hurry
- **WHEN** the Studio is opened and Clients is tapped at once
- **THEN** Clients is shown, and "Add a client" opens its form

### Requirement: The layout for owner and accounting
For the owner and accounting the Studio SHALL have the places of QuickBooks Online: **Dashboard**; **Sales** with Invoices, Estimates and Customers; **Expenses** with Expenses, Bills and Vendors; **Reports**; and **Atelier** with Orders, Designs, Costing, Materials and Growth. On a screen at least 900 px wide and more than 500 px high the tabs SHALL be a menu on the left with **+ New** on top, and a page SHALL take the place of the list.

#### Scenario: On a computer
- **WHEN** the owner opens the Studio on a wide screen
- **THEN** the menu is on the left, + New is its first entry, and what is chosen fills the rest

#### Scenario: On an iPhone
- **WHEN** accounting opens the Studio on an iPhone
- **THEN** the same five places are the tabs at the bottom, and + is at the top of each

### Requirement: The words of an accountant
In that layout the app SHALL say customer, vendor, estimate, invoice and bill. What a client gets SHALL stay a quotation and a statement of account. An invoice's page SHALL say that it is not a BIR-compliant sales invoice. Find SHALL know both words.

#### Scenario: Found by either word
- **WHEN** the owner types "client" or "customers" in Find
- **THEN** the customers' list is offered

#### Scenario: The document keeps its name
- **WHEN** an estimate is shared
- **THEN** the PDF says Quotation, with the same number

### Requirement: The Dashboard
The Dashboard SHALL show, for a period that is chosen there: income, expenses and what is left; what customers owe, overdue and not due yet; the balance of each place money is kept; and the largest expenses by kind. It SHALL show the next fittings and deliveries, how many garments are at each stage, and what waits for a decision, among it recurring expenses that are due. Each SHALL open what it counts, a report for the same period. A figure SHALL stand beside every bar.

#### Scenario: What is overdue
- **WHEN** the owner taps the overdue amount
- **THEN** the invoices are shown, filtered to those that are overdue, and their total is that amount

### Requirement: Charts on the Dashboard
The Dashboard SHALL draw income beside expenses for each month, and the money in cash, bank and e-wallets at the end of each. The months SHALL be those of the period when it has 3 to 12, else the last 6 up to its end. An axis SHALL begin at zero. A colour SHALL keep its meaning, and SHALL be told apart in light and dark mode and by colour-blind people.

#### Scenario: A year
- **WHEN** the owner chooses last year as the Dashboard's period
- **THEN** the charts have its twelve months

### Requirement: The figures behind a chart
The exact figures of one month SHALL stand above each chart: of the last one, or of the one that is tapped, pointed at or reached by keyboard. A tap on them SHALL open the report they are from. Nothing SHALL be only in the drawing.

#### Scenario: December
- **WHEN** the owner taps December in the chart of income and expenses
- **THEN** December's income, expenses and net income stand above it, and one more tap opens the Profit and Loss of December with the same figures

#### Scenario: Without seeing the drawing
- **WHEN** a screen reader or the keyboard goes through a chart
- **THEN** each month says its name and its exact figures

### Requirement: Lists that are tables
The lists of that layout SHALL be filtered by status, period and person where they have them, sorted by any column, searched, and SHALL show the total of all that was found. On a wide screen they SHALL be tables with the likeliest action and a menu of others at the end of each line; on a narrow one, rows. How a list is filtered and sorted SHALL stay while the Studio is open.

#### Scenario: Paid this month
- **WHEN** the invoices are filtered to paid, and to this month
- **THEN** only those are listed, and the total is theirs

#### Scenario: Back to a filtered list
- **WHEN** an invoice is opened from a filtered list, and closed
- **THEN** the list has the same filter, order and place

### Requirement: New
Add SHALL offer that layout's forms as QuickBooks Online orders them: for customers (receive payment, estimate, statement, customer), for vendors (expense, bill, pay a bill, vendor), other (transfer, journal entry, recurring expense), and then the atelier's. What belongs to the page that is open SHALL come first.

#### Scenario: A payment from anywhere
- **WHEN** accounting taps + New, and Receive payment
- **THEN** the form opens with the invoice that is overdue longest and its balance filled in
