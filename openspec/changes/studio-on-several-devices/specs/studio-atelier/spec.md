## ADDED Requirements

### Requirement: One list of clients
The Dressmaker's clients and the Studio's clients SHALL be the same people, on every device of a Studio. A client, a new name or a new measurement made in either place SHALL show in the other. A measurement taken over SHALL be kept as its own dated set, and an earlier one SHALL never be overwritten. The class's sample measurements SHALL NOT become a client.

#### Scenario: Measured on the other phone
- **WHEN** a client's waist is measured on one phone, and both have synced
- **THEN** the client's profile on the other phone SHALL have the new waist, and the earlier measurements SHALL still be listed with their date

#### Scenario: A measurement nobody took
- **WHEN** a profile still has the app's default hip
- **THEN** the default SHALL NOT be recorded as the client's hip
