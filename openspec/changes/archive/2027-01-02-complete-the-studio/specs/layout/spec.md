## MODIFIED Requirements

### Requirement: Lookbook and comparison
The designer's Styles tab SHALL show each style of a family with its drawing and source, make a tapped style the current one, and compare up to three styles side by side with their pieces and fabric. The drawings SHALL be there by themselves once the styles' code has loaded.

#### Scenario: A fourth style compared
- **WHEN** three styles are compared and a fourth is ticked
- **THEN** it SHALL NOT be added, and the app SHALL say to untick one first

#### Scenario: The first time Styles is opened
- **WHEN** Styles is opened before the styles' code has loaded
- **THEN** every drawing SHALL appear without a tap

## ADDED Requirements

### Requirement: Every screen fits
Every view, sheet and page of the app SHALL fit an iPhone (375 px wide) and an iPad, upright and on its side, in light and in dark. No text SHALL be cut off or run off the side, no amount SHALL break over two lines, also in the millions, every button SHALL be at least 44 px and not under another one, and the end of a page SHALL be above the tab bar. An audit SHALL open every screen and measure this, and SHALL fail for a page it does not know.

#### Scenario: A new page
- **WHEN** a page is added to the Studio and not to the audit
- **THEN** the audit SHALL say so

#### Scenario: Seven figures
- **WHEN** a client owes ₱1,234,567.89
- **THEN** the amount SHALL be on one line on every screen that shows it
