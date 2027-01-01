# studio-atelier Specification

## Purpose

The people and ideas of the TDR Studio: clients with their dated measurements, the design library, suppliers, and the Today page.

## Requirements

### Requirement: Clients and dated measurements
The Studio SHALL keep the client fields of story 11.0 §1B, and dated measurement sets in inches or cm with the §1C fields and custom fields. A new set never overwrites an earlier one. Each set links to the client and, when given, the order. Measurements that the drafting also uses fill the drafting profile.
#### Scenario: Measurements updated
- **WHEN** the owner records new measurements for a client
- **THEN** the earlier set stays in the history with its date

### Requirement: Design library and suppliers
The Studio SHALL keep designs with the §1D fields, categories and encrypted sketches and photos, and suppliers with the §1H fields and their purchase history.
#### Scenario: A design with a sketch
- **WHEN** the owner saves a design with a sketch
- **THEN** the sketch is stored encrypted and shown with the design

### Requirement: Dashboard
The Studio SHALL show active clients, current quotations, pending approvals, active projects, low materials, recent purchases and outstanding balances. Each item is shown only to roles allowed to see it.
#### Scenario: Low stock
- **WHEN** a material falls below its reorder level
- **THEN** the dashboard lists it under materials running low

### Requirement: One list of clients
The Dressmaker's clients and the Studio's clients SHALL be the same people, on every device of a Studio and in every list of it, whichever tab is opened first. A client, a new name or a new measurement made in either place SHALL show in the other. A measurement taken over SHALL be kept as its own dated set, and an earlier one SHALL never be overwritten. The class's sample measurements SHALL NOT become a client.

#### Scenario: Measured on the other phone
- **WHEN** a client's waist is measured on one phone, and both have synced
- **THEN** the client's profile on the other phone SHALL have the new waist, and the earlier measurements SHALL still be listed with their date

#### Scenario: A measurement nobody took
- **WHEN** a profile still has the app's default hip
- **THEN** the default SHALL NOT be recorded as the client's hip

#### Scenario: Straight to Orders
- **WHEN** a client was added in the Dressmaker, and Orders or Costing is opened before Clients
- **THEN** that client SHALL be there to choose

### Requirement: The Studio fits an iPhone
Every line of the Studio SHALL fit the width of an iPhone. A long value SHALL go under its name, and a button SHALL stay where it can be tapped.

#### Scenario: Who owes what
- **WHEN** the Money tab is shown 390 pixels wide, in Safari or in Chrome
- **THEN** each order's amounts and Receive payment SHALL be inside the list, with nothing cut off at the side
