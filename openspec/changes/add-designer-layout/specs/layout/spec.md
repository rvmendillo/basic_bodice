## ADDED Requirements

### Requirement: One switch, two layouts
The system SHALL offer one switch, Dressmaker | Designer, kept in the settings, and SHALL show the tab bar of the layout chosen. A first start SHALL keep the dressmaker's layout.

#### Scenario: Switch to Designer
- **WHEN** the person taps Designer
- **THEN** the tab bar SHALL show Styles, 3D, Spec and Export, and the choice SHALL be kept for the next start

### Requirement: Lookbook and comparison
The designer's Styles tab SHALL show each style of a family with its drawing and source, make a tapped style the current one, and compare up to three styles side by side with their pieces and fabric.

#### Scenario: A fourth style compared
- **WHEN** three styles are compared and a fourth is ticked
- **THEN** it SHALL NOT be added, and the app SHALL say to untick one first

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
