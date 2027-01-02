## MODIFIED Requirements

### Requirement: Clients and dated measurements
The Studio SHALL keep the client fields of story 11.0 §1B, and dated measurement sets in inches or cm with the §1C fields and custom fields. A new set never overwrites an earlier one. Each set links to the client and, when given, the order, and has a date that can be chosen (today unless changed). A set taken by mistake SHALL be put away and can be brought back. Measurements that the drafting also uses fill the drafting profile, from the newest set that has them.

#### Scenario: Measurements updated
- **WHEN** the owner records new measurements for a client
- **THEN** the earlier set stays in the history with its date

#### Scenario: A set from last month
- **WHEN** a set is recorded with last month's date and a newer one exists
- **THEN** it stands in the history at its date, and the drafting keeps the newer measurements

#### Scenario: Taken by mistake
- **WHEN** a set is put away
- **THEN** it no longer counts, and can be brought back

### Requirement: Design library and suppliers
The Studio SHALL keep designs with the §1D fields and categories, with or without a client, and with several encrypted sketches and photos each. The library SHALL be searched and filtered by category, and a design's details and photo can be taken into a quotation. Suppliers SHALL be kept with the §1H fields, can be changed, and open with their purchase history.

#### Scenario: A design with a sketch
- **WHEN** the owner saves a design with a sketch
- **THEN** the sketch is stored encrypted and shown with the design

#### Scenario: A design without a client
- **WHEN** a design is saved with no client
- **THEN** it is in the library, and can be used for any client's quotation

#### Scenario: Photos added on two devices
- **WHEN** two devices each add a photo to the same design offline, then sync
- **THEN** the design has both

### Requirement: Dashboard
The Studio SHALL show active clients, current quotations, pending approvals, active projects, low materials, recent purchases and outstanding balances. It SHALL name the materials at their reorder level, the fittings and deliveries of the next 14 days and the late ones, the balances that are late, and the latest purchases. Each SHALL open the place it is about. Each item is shown only to roles allowed to see it.

#### Scenario: Low stock
- **WHEN** a material falls to its reorder level
- **THEN** the dashboard names it under materials running low, and a tap opens the material

#### Scenario: A fitting next week
- **WHEN** a fitting has its next appointment in six days
- **THEN** Today shows it with its day and time, and a tap opens the order
