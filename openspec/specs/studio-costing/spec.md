# studio-costing Specification

## Purpose

What a garment costs and what to charge for it: labor, materials and overhead, three pricing methods side by side, and who may see any of it.

## Requirements

### Requirement: Labor activities and rates
Labor activities and hourly rates SHALL be editable, starting with the story 11.0 §1I defaults: a rate or name changed, an activity added, one put away. Partial hours and special activities are allowed, and a garment can have its own rate for an activity. Hours × rate = cost. Hours already logged SHALL keep the rate they were logged at.

#### Scenario: Labor test
- **WHEN** design 2 h × ₱350, pattern 5 × 300, toile 4 × 250, cutting 3 × 200, construction 15 × 250 and finishing 5 × 200 are entered
- **THEN** the total is 34 hours and ₱8,550

#### Scenario: A rate goes up
- **WHEN** the construction rate changes from ₱250 to ₱300 after 4 hours were logged
- **THEN** those hours still cost ₱1,000, and new ones are logged at ₱300

### Requirement: Three pricing methods, compared
The calculator SHALL compute cost-plus, 2.5× labor and 3× labor side by side, and SHALL show how each price is made up, line by line:
- the material markup is applied once;
- multipliers apply to labor only;
- neither overhead nor the cost-plus profit is added to a multiplier price unless configured;
- markup on cost and margin on price are both shown;
- overrides of a quantity or cost need a note.

#### Scenario: The three methods
- **WHEN** material ₱5,040, markup 15%, labor ₱8,550, overhead 10% and profit 25% are used
- **THEN**
  - cost-plus is ₱19,001.25 (material selling value 5,796, overhead 855, production 15,201, profit 3,800.25);
  - 2.5× is ₱27,171.00;
  - 3× is ₱31,446.00.

#### Scenario: A cost replaced
- **WHEN** a line's cost is replaced and no note says why
- **THEN** the costing is refused with that message

### Requirement: Exact money
Money SHALL be computed exactly, without binary floats, and shown in PHP, rounded half up to the centavo. Costs SHALL keep their fractions until they are shown. A price agreed with a client, a payment, a bill and an entry in the books SHALL be whole centavos.
#### Scenario: No float drift
- **WHEN** ₱250 ÷ 36 × 45 is computed
- **THEN** the result is exactly ₱312.50

#### Scenario: An agreed price
- **WHEN** a quotation is made from a price worked out as 29515/36 pesos
- **THEN** the quotation, its order and the balance owed SHALL be exactly ₱819.86

### Requirement: The owner's own percentages
The general markup, overhead, profit and multipliers SHALL be settings that the owner changes, and SHALL be changed for one costing alone. A material SHALL have its own markup or its own selling price when the owner sets one.

#### Scenario: One material's markup
- **WHEN** beads have a markup of 40% and the general markup is 15%
- **THEN** a costing charges the beads at their cost plus 40%, and every other material at its cost plus 15%

### Requirement: A costing that is kept
A costing SHALL be kept with its lines, labor, settings and notes, opened again, changed and quoted. A quotation made from it SHALL keep its own copy, so a later change to the costing or to a price does not alter the quotation.

#### Scenario: Kept for later
- **WHEN** a costing is kept and opened a week later
- **THEN** every line, hour, note and setting is there, and the prices are computed from the stock of that day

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
