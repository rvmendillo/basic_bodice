## ADDED Requirements

### Requirement: From the draft
A costing for a client with a draft in the Dressmaker SHALL offer the garment's name, and the spec sheet's materials as a list to tick off. Under a fabric with a known width it SHALL say how much of it the draft needs, folded, in the unit it is sold by, and a tap SHALL type that. Taking fabric from stock for an order SHALL offer the same. Nothing SHALL be filled in without a tap, and what is typed afterwards SHALL stay.

#### Scenario: Crepe of 60 inches
- **WHEN** a crepe 60 inches wide is chosen for a client's godet skirt
- **THEN** the line says how many yards the draft needs at 60 inches, and a tap types them

#### Scenario: A ribbon
- **WHEN** a ribbon or a material without a width is chosen
- **THEN** nothing is said about the draft

#### Scenario: Another client
- **WHEN** the client of the costing is changed
- **THEN** the offers are those of the other client's draft, and what was typed stays
