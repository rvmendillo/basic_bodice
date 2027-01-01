## MODIFIED Requirements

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

## ADDED Requirements

### Requirement: The Studio fits an iPhone
Every line of the Studio SHALL fit the width of an iPhone. A long value SHALL go under its name, and a button SHALL stay where it can be tapped.

#### Scenario: Who owes what
- **WHEN** the Money tab is shown 390 pixels wide, in Safari or in Chrome
- **THEN** each order's amounts and Receive payment SHALL be inside the list, with nothing cut off at the side
