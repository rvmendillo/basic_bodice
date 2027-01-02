# studio-data

## ADDED Requirements

### Requirement: It syncs without opening the Studio
A device in an organization SHALL sync after the app is opened or unlocked, when it comes back to the screen or online, and shortly after a change, whether the Studio, the Dressmaker or the Designer is open. It SHALL NOT delay the first screen. Without a connection it SHALL wait. A device that was given a place while it was away SHALL take it by itself.

#### Scenario: Only the Dressmaker is open
- **WHEN** a client is measured in the Dressmaker and the Studio is not opened
- **THEN** the other devices have the new measurements after their next sync

#### Scenario: Approved meanwhile
- **WHEN** a device with nothing of its own was approved with a role, and its app is opened
- **THEN** the organization's clients appear in its Dressmaker without a tap in the Studio

#### Scenario: Several organizations on one device
- **WHEN** the app stays open
- **THEN** the open organization syncs as before, and the others at least once an hour

### Requirement: A branch for each organization
The first organization SHALL stay on the branch `studio-data`. Each further one SHALL have a branch of its own, named by its ID. Everything in them SHALL be sealed as before, and a push to one SHALL start no build.

#### Scenario: Two organizations
- **WHEN** both sync at the same time
- **THEN** each writes only to its own branch
