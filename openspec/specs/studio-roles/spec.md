# studio-roles Specification

## Purpose

Who may see and do what in the TDR Studio: six roles, how a device gets and loses one, and the separate key for everything about money.

## Requirements

### Requirement: Roles on the app's users
The owner SHALL assign each app user one role: owner/admin, designer, pattern maker, seamstress, production assistant or accounting staff. The role decides which Studio views and actions are offered. Owner/admin has full access.
#### Scenario: A seamstress opens the Studio
- **WHEN** a user with the seamstress role opens the Studio
- **THEN** she sees orders, production stages, fittings and her assigned work; prices, costs, rates and accounting are not shown

### Requirement: Finance data sealed by role
Costs, purchase prices, labor rates, markups, prices, payments and accounting SHALL be encrypted with a separate finance key, wrapped only for the devices of owner/admin and accounting staff users. Hiding is not left to the screen.
#### Scenario: A device without finance access
- **WHEN** a production assistant's device syncs
- **THEN** it receives the finance records only as ciphertext it cannot open
