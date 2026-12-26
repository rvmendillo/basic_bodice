## ADDED Requirements

### Requirement: Signed, sealed, expiring requests
A new registration request SHALL be signed over all its fields, SHALL expire 7 days after it is made, SHALL use base64url throughout, and SHALL seal its name, owner and place so that only a device that opens the notes can read them, once the users file holds the approvers' key.

#### Scenario: A changed request
- **WHEN** any field of a request is changed
- **THEN** approving it SHALL be refused, because its signature does not match

#### Scenario: Before unlocking
- **WHEN** an approved device opens a sealed request with the notes locked
- **THEN** the request SHALL show no name until the notes are unlocked

### Requirement: Renewing a request
A device SHALL renew its own request with the same key and ids, new dates and a new signature, and the native app SHALL do so on its own within a day of expiry.

#### Scenario: Expired
- **WHEN** a device's request has expired
- **THEN** the device SHALL offer to renew it, and the renewed request SHALL be approvable for 7 days
