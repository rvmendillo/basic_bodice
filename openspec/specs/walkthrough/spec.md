# walkthrough Specification

## Purpose

The guided tour of each layout and the in-app instructions: what the tour shows, how it waits for the user's own taps, and where the same steps are written down.

## Requirements

### Requirement: A guided tour of each layout
The system SHALL offer a guided tour of the current layout once at the first start on a device. It SHALL run the tour again from About › Take the tour. Each step SHALL ring one control and say what it does.

#### Scenario: First start
- **WHEN** the app starts for the first time on a device
- **THEN** a toast SHALL offer the tour of the current layout, and SHALL not offer it again

### Requirement: The tour waits for the user's taps
A step on a control that moves between screens SHALL move on when the user taps that control, and Show me SHALL make the tap for them. The tour SHALL NOT change measurements, profiles or settings.

#### Scenario: Show me
- **WHEN** the user taps Show me on the Draft step
- **THEN** the Draft screen SHALL open and the tour SHALL move to the next step

#### Scenario: Ending
- **WHEN** the user presses Escape or taps ×
- **THEN** the tour SHALL end and leave the screen as it is

### Requirement: Instructions
About › How to use SHALL list the steps of both layouts' tours as instructions.

#### Scenario: How to use
- **WHEN** the user opens How to use
- **THEN** it SHALL list the Dressmaker's and the Designer's steps, with Take the tour
