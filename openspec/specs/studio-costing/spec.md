# studio-costing Specification

## Purpose

What a garment costs and what to charge for it: labor, materials and overhead, three pricing methods side by side, and who may see any of it.

## Requirements

### Requirement: Labor activities and rates
Labor activities and hourly rates SHALL be editable, starting with the story 11.0 §1I defaults. Partial hours and special activities are allowed, and rates can differ per garment. Hours × rate = cost.
#### Scenario: Labor test
- **WHEN** design 2 h × ₱350, pattern 5 × 300, toile 4 × 250, cutting 3 × 200, construction 15 × 250 and finishing 5 × 200 are entered
- **THEN** the total is 34 hours and ₱8,550

### Requirement: Three pricing methods, compared
The calculator SHALL compute cost-plus, 2.5× labor and 3× labor side by side, with each breakdown:
- the material markup is applied once;
- multipliers apply to labor only;
- neither overhead nor the cost-plus profit is added to a multiplier price unless configured;
- markup on cost and margin on price are both shown;
- percentages and multipliers are editable;
- overrides of a quantity or cost need a note.
#### Scenario: The three methods
- **WHEN** material ₱5,040, markup 15%, labor ₱8,550, overhead 10% and profit 25% are used
- **THEN**
  - cost-plus is ₱19,001.25 (material selling value 5,796, overhead 855, production 15,201, profit 3,800.25);
  - 2.5× is ₱27,171.00;
  - 3× is ₱31,446.00.

### Requirement: Exact money
Money SHALL be computed exactly, without binary floats, and shown in PHP, rounded half up to the centavo. Costs SHALL keep their fractions until they are shown. A price agreed with a client, a payment, a bill and an entry in the books SHALL be whole centavos.
#### Scenario: No float drift
- **WHEN** ₱250 ÷ 36 × 45 is computed
- **THEN** the result is exactly ₱312.50

#### Scenario: An agreed price
- **WHEN** a quotation is made from a price worked out as 29515/36 pesos
- **THEN** the quotation, its order and the balance owed SHALL be exactly ₱819.86
