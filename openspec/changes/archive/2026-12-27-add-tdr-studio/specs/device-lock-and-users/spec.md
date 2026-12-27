## ADDED Requirements
### Requirement: A role per user
Each app user SHALL have a Studio role. The first user is owner/admin. Only an owner/admin can change roles, and the last owner/admin cannot be demoted.
#### Scenario: Last owner
- **WHEN** the only owner/admin tries to change their own role
- **THEN** the change is refused with a message
