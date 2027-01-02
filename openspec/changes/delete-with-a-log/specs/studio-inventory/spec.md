## MODIFIED Requirements

### Requirement: Stock counted and put right
Counting the stock SHALL take what is really there; the app works out the difference and records it with a note. A move recorded by mistake SHALL be voided, and stays in the history, or deleted, when nothing recorded later needs it. Where something needs it, the app SHALL say what.

#### Scenario: Counted less
- **WHEN** a batch shows 5 yards and the owner counts 4.5
- **THEN** a correction of 0.5 yards less is recorded, with the note

#### Scenario: Needed later
- **WHEN** the owner voids or deletes a purchase whose cloth was used for an order
- **THEN** it is refused, and the app names the order
