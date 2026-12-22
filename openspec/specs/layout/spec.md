# layout Specification

## Purpose

The dressmaker's layout: clients and fittings, measuring, drafting, and cutting with how much fabric to buy.

## Requirements

### Requirement: The dressmaker's layout
The app SHALL offer the tabs Clients, Measure, Draft and Cut, with the pattern inside Draft and the exports inside Cut.

#### Scenario: The pattern from Draft
- **WHEN** the user taps See the pattern in Draft
- **THEN** the pattern SHALL show and the Draft tab SHALL stay selected

### Requirement: How much fabric to buy
The Cut tab SHALL lay the cutting list on fabric folded selvage to selvage and say how much to buy, in yards and metres.

#### Scenario: A wider fabric
- **WHEN** the user picks a wider fabric
- **THEN** the length needed SHALL not grow

### Requirement: Clients and fittings
Each client SHALL keep a next fitting date and notes, and the next fitting SHALL come first.

#### Scenario: A fitting today
- **WHEN** a client's fitting is today
- **THEN** that client SHALL come first and say "Fitting today"
