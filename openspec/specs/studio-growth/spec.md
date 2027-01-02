# studio-growth Specification

## Purpose

Looking ahead in the TDR Studio: what sells and what it earns, comparing suppliers, inquiries and campaigns, and messages to clients.

## Requirements

### Requirement: Analytics, suppliers, CRM and marketing
The Studio SHALL show monthly sales and expenses, gross profit, receivables, best-selling categories, most-used fabrics, production performance and the client repeat rate. It compares suppliers and keeps client history, preferences and important dates, and marketing campaigns, inquiries and offers.
#### Scenario: Repeat rate
- **WHEN** 2 of 5 clients have more than one order
- **THEN** the repeat rate shows 40%

### Requirement: Messages without an integration
Until a Messenger integration is set up, the Studio SHALL prepare appointment reminders, order updates, ready-for-pick-up and balance messages, and quotation notices, as text for the share sheet. The owner can change the text first. A balance is offered only to roles that see money. Nothing is sent automatically.

#### Scenario: Appointment reminder
- **WHEN** the owner opens Messages on an order with a fitting and taps Share
- **THEN** the share sheet opens with the reminder, its day and time

### Requirement: A plan of posts
The Studio SHALL keep planned posts with a date, a channel, the text, a campaign, and whether each is an idea, ready or posted.

#### Scenario: Next week's posts
- **WHEN** a post is planned for Friday
- **THEN** it stands in the plan at its date with its status
