## MODIFIED Requirements

### Requirement: Corrections keep the history
A payment, expense, bill or entry recorded wrongly SHALL be corrected, voided with a reason, or deleted. A voided one SHALL stay in the list at ₱0.00 and in the journal, and an entry on the day of the voiding takes it back, so a month that is over does not change. A deleted one SHALL leave the list and the books as if it had never been there, and the log keeps it. What happened otherwise is voided; what never happened is deleted, and the app SHALL say so where one chooses.

#### Scenario: Cancelled next month
- **WHEN** a payment of December is voided in January
- **THEN** December's statements are as they were, and January shows the amount taken back

#### Scenario: Corrected next month
- **WHEN** a payment of ₱5,000.00 of December is corrected to ₱6,000.00 in January
- **THEN** December's statements are as they were, and January has the ₱1,000.00

#### Scenario: Recorded twice
- **WHEN** an expense that was recorded twice is deleted
- **THEN** it is in no list, no total and no statement, and the log says who deleted it and what it was
