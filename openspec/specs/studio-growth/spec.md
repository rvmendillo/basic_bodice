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
Until a Messenger integration is set up, the Studio SHALL prepare appointment reminders, order updates and quotation notices as text for the share sheet. Nothing is sent automatically.
#### Scenario: Appointment reminder
- **WHEN** the owner taps Remind on a fitting
- **THEN** the share sheet opens with the reminder text
