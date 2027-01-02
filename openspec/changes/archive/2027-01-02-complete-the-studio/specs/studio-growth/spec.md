## MODIFIED Requirements

### Requirement: Messages without an integration
Until a Messenger integration is set up, the Studio SHALL prepare appointment reminders, order updates, ready-for-pick-up and balance messages, and quotation notices, as text for the share sheet. The owner can change the text first. A balance is offered only to roles that see money. Nothing is sent automatically.

#### Scenario: Appointment reminder
- **WHEN** the owner opens Messages on an order with a fitting and taps Share
- **THEN** the share sheet opens with the reminder, its day and time

## ADDED Requirements

### Requirement: A plan of posts
The Studio SHALL keep planned posts with a date, a channel, the text, a campaign, and whether each is an idea, ready or posted.

#### Scenario: Next week's posts
- **WHEN** a post is planned for Friday
- **THEN** it stands in the plan at its date with its status
