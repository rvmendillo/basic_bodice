## ADDED Requirements

### Requirement: Deleting asks once, and can be taken back
Each record's page SHALL end with its deleting, for whoever may change it. Deleting SHALL open a page that names the record, what goes with it and what stays, with a field for the reason. After it one is back where the record was opened from, with Undo in the message. A list of what was deleted SHALL be found by its name and from the Audit log, and each SHALL have **Bring it back**.

#### Scenario: Taken back at once
- **WHEN** the person taps Undo after deleting an order
- **THEN** the order is there again with everything that went with it, and the screen is where it was

#### Scenario: A page about something deleted
- **WHEN** a record is deleted on another device while its page is open here
- **THEN** the page closes, and no row leads to it any more

### Requirement: The last tap wins
When another tab is tapped while the Studio still opens one, the last SHALL be shown and SHALL answer taps. Leaving the Studio SHALL end an opening under way. Opening a tab SHALL NOT wait for the log.
#### Scenario: Two tabs in a hurry
- **WHEN** the Studio is opened and Clients is tapped at once
- **THEN** Clients is shown, and "Add a client" opens its form
