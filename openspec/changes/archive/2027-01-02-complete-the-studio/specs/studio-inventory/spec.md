## ADDED Requirements

### Requirement: Materials and batches that open
A material SHALL open to all its fields of story 11.0 §1E, its batches and its moves, and SHALL be changed there. Its purchase unit SHALL stay as it is once something was bought, for the recorded quantities are in it. Each batch SHALL keep its lot, place, usability, note and a photo or PDF of its receipt. A batch marked not usable SHALL not be offered or counted as stock on hand; its cost stays.

#### Scenario: Not usable
- **WHEN** a batch of 3 yards is marked not usable
- **THEN** the material shows 3 yards less to use, and a withdrawal does not take from it

### Requirement: Purchases with their day and payment
A purchase SHALL have a date, a supplier, and how it was paid: a payment method, on account with a due date, or already owned (posted to the owner's equity). A quantity can be typed in the purchase unit or in the unit the material is used in.

#### Scenario: Bought on account
- **WHEN** 2 yards are bought on account, due on the 30th
- **THEN** the supplier's bill is in the payables with that due date

### Requirement: Stock counted and put right
Counting the stock SHALL take what is really there; the app works out the difference and records it with a note. A move recorded by mistake SHALL be cancelled when nothing recorded later needs it, and stays in the history. Where something needs it, the app SHALL say so.

#### Scenario: Counted less
- **WHEN** a batch shows 5 yards and the owner counts 4.5
- **THEN** a correction of 0.5 yards less is recorded, with the note

#### Scenario: Needed later
- **WHEN** the owner cancels a purchase whose cloth was used for an order
- **THEN** it is refused, and the app says why
