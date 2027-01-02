## ADDED Requirements

### Requirement: The owner back from their copy
A phone that restores the copy of the Studio's owner (capability own-copies) SHALL be the owner again at its next sync, also when the Studio's keys were renewed since. The key for that SHALL lie only inside the encrypted copy. An owner's device that was taken out of the Studio SHALL leave no copy that can do this.

#### Scenario: The owner's phone is lost
- **WHEN** the owner restores their copy on a new approved phone and syncs
- **THEN** that phone is the Studio's owner, with every record, and the others keep working

#### Scenario: A copy of a phone that was taken out
- **WHEN** a copy is restored from an owner's phone that was taken out of the Studio afterwards
- **THEN** it gives no place in the Studio: the device asks to join
