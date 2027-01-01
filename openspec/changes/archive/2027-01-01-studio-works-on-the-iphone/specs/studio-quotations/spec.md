## ADDED Requirements

### Requirement: Amounts that add up
Each price on a quotation SHALL be whole centavos. The garment and its services SHALL add up to the total, and the payment schedule SHALL add up to the total.

#### Scenario: A price with a fraction
- **WHEN** a quotation has a garment worked out as ₱819.8611 and a service of ₱100.005
- **THEN** it SHALL show ₱819.86 and ₱100.01, the total ₱919.87, and payments that add up to ₱919.87
