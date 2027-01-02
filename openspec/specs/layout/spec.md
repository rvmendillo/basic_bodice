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

### Requirement: One switch, two layouts
The system SHALL offer one switch, Dressmaker | Designer, kept in the settings, and SHALL show the tab bar of the layout chosen. A first start SHALL keep the dressmaker's layout.

#### Scenario: Switch to Designer
- **WHEN** the person taps Designer
- **THEN** the tab bar SHALL show Styles, 3D, Spec and Export, and the choice SHALL be kept for the next start

### Requirement: Lookbook and comparison
The designer's Styles tab SHALL show each style of a family with its drawing and source, make a tapped style the current one, and compare up to three styles side by side with their pieces and fabric. The drawings SHALL be there by themselves once the styles' code has loaded.

#### Scenario: A fourth style compared
- **WHEN** three styles are compared and a fourth is ticked
- **THEN** it SHALL NOT be added, and the app SHALL say to untick one first

#### Scenario: The first time Styles is opened
- **WHEN** Styles is opened before the styles' code has loaded
- **THEN** every drawing SHALL appear without a tap

### Requirement: Variations on the person
The designer's 3D tab SHALL change the style, its length and the fabric colour, and show them on the person made from the measurements, with nothing uploaded.

#### Scenario: Fabric colour
- **WHEN** a fabric colour is chosen
- **THEN** the person's garment SHALL use it, and the choice SHALL be kept with the look

### Requirement: Spec sheet and grading
The designer's Spec tab SHALL show the points of measure, the pieces and fabric, the materials, and the sizes graded from a base size by the designer's own rules. Any size SHALL be drafted from its own measurements by the notes' steps, never scaled.

#### Scenario: Draft a graded size
- **WHEN** the designer drafts size 12 from a size 8 block
- **THEN** a new profile SHALL hold the size 12 measurements, and its pattern SHALL be drafted from them

#### Scenario: Rules that cannot be read
- **WHEN** a grade rule is not a number of inches from 0 to 4
- **THEN** that rule SHALL go back to its default

### Requirement: Studio layout
The layout switch SHALL offer Studio beside Dressmaker and Designer. Its tabs are Today (the dashboard), Clients, Costing, Orders and Money. Each role sees only its allowed tabs. The layout is designed for iPad first and also works on iPhone and desktop, in portrait and landscape, with 44 px targets.
#### Scenario: iPad landscape
- **WHEN** the Studio opens on an iPad in landscape
- **THEN** a list and its detail are shown side by side

### Requirement: Every screen fits
Every view, sheet and page of the app SHALL fit an iPhone (375 px wide) and an iPad, upright and on its side, in light and in dark. No text SHALL be cut off or run off the side, no amount SHALL break over two lines, also in the millions, every button SHALL be at least 44 px and not under another one, and the end of a page SHALL be above the tab bar. An audit SHALL open every screen and measure this, and SHALL fail for a page it does not know.

#### Scenario: A new page
- **WHEN** a page is added to the Studio and not to the audit
- **THEN** the audit SHALL say so

#### Scenario: Seven figures
- **WHEN** a client owes ₱1,234,567.89
- **THEN** the amount SHALL be on one line on every screen that shows it
