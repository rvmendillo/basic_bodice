## MODIFIED Requirements

### Requirement: Exact money
Money SHALL be computed exactly, without binary floats, and shown in PHP, rounded half up to the centavo. Costs SHALL keep their fractions until they are shown. A price agreed with a client, a payment, a bill and an entry in the books SHALL be whole centavos.
#### Scenario: No float drift
- **WHEN** ₱250 ÷ 36 × 45 is computed
- **THEN** the result is exactly ₱312.50

#### Scenario: An agreed price
- **WHEN** a quotation is made from a price worked out as 29515/36 pesos
- **THEN** the quotation, its order and the balance owed SHALL be exactly ₱819.86
