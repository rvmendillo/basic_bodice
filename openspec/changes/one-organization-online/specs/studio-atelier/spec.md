# studio-atelier

## ADDED Requirements

### Requirement: A client's draft on every device
In an organization, a client's profile in the Dressmaker and the Designer SHALL be the same on the devices of the owner, the designers and the pattern makers: garment, style, darts and curves, size for sale, steps done, notes, the spec sheet's materials, and the look. Nothing of a face SHALL be in it. The later change of a field SHALL stay, the earlier one SHALL be in the log. A step ticked off SHALL be no entry in the log.

#### Scenario: Begun on the iPhone, finished on the iPad
- **WHEN** a style is chosen and five steps are done on one device, and both have synced
- **THEN** the other opens that client with the same garment, style, notes and steps

#### Scenario: A face
- **WHEN** a profile with a matched face is synced
- **THEN** no device and no file has the face, its photo or its numbers, and the other device shows the person without it

#### Scenario: A role without designs
- **WHEN** a seamstress's or an accountant's device syncs
- **THEN** it does not open the drafts, and its own Dressmaker stays as it is
