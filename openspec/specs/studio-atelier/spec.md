# studio-atelier Specification

## Purpose

The people and ideas of the TDR Studio: clients with their dated measurements, the design library, suppliers, and the Today page.

## Requirements

### Requirement: Clients and dated measurements
The Studio SHALL keep the client fields of story 11.0 §1B, and dated measurement sets in inches or cm with the §1C fields and custom fields. A new set never overwrites an earlier one. Each set links to the client and, when given, the order. Measurements that the drafting also uses fill the drafting profile.
#### Scenario: Measurements updated
- **WHEN** the owner records new measurements for a client
- **THEN** the earlier set stays in the history with its date

### Requirement: Design library and suppliers
The Studio SHALL keep designs with the §1D fields, categories and encrypted sketches and photos, and suppliers with the §1H fields and their purchase history.
#### Scenario: A design with a sketch
- **WHEN** the owner saves a design with a sketch
- **THEN** the sketch is stored encrypted and shown with the design

### Requirement: Dashboard
The Studio SHALL show active clients, current quotations, pending approvals, active projects, low materials, recent purchases and outstanding balances. Each item is shown only to roles allowed to see it.
#### Scenario: Low stock
- **WHEN** a material falls below its reorder level
- **THEN** the dashboard lists it under materials running low
