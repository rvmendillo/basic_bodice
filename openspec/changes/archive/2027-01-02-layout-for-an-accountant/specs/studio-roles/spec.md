## ADDED Requirements

### Requirement: What each role opens
The owner and accounting SHALL have the tabs Dashboard, Sales, Expenses, Reports and Atelier. Designer and pattern maker SHALL have Today, Clients and Orders; seamstress and assistant Today and Orders, without money. Accounting SHALL open customers, with their contact, measurements and fittings, and SHALL NOT open designs or record measurements. Which tabs and pages a person has SHALL follow from their role alone.

#### Scenario: Accounting opens a customer
- **WHEN** someone with the accounting role opens Sales › Customers and taps a customer
- **THEN** they see the contact, invoices, payments, estimates, measurements and fittings, and no design

#### Scenario: A role without money
- **WHEN** a seamstress opens the Studio
- **THEN** it has Today and Orders as before, and no page of the other layout opens
