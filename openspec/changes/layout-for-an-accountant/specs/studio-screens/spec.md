## ADDED Requirements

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

## MODIFIED Requirements

### Requirement: Short pages
Every page SHALL say under its title what it is about: whose measurements, which order, which batch. The page of a record SHALL say what matters now, and SHALL offer its parts as rows with their state, each opening a page of its own. A row that goes to a page SHALL be marked with ›, and one that opens in place with ⌄. No tab SHALL have more than three parts, except Atelier, which has five. What is set once SHALL be in one place, Settings.

#### Scenario: An order at a glance
- **WHEN** the owner opens an order with a balance and a fitting in two days
- **THEN** its rows say what is left to pay and when the fitting is, and a tap opens the payments or the fittings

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
