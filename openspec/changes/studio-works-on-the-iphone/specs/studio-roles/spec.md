## MODIFIED Requirements

### Requirement: Roles on the app's users
The owner SHALL assign each app user one role: owner/admin, designer, pattern maker, seamstress, production assistant or accounting staff. The role decides which Studio views and actions are offered. Owner/admin has full access. On a shared device each person SHALL open the Studio with their own role, and a person without money access SHALL NOT mark money records as read or sent. In a shared Studio a person without a role SHALL see what a seamstress sees.

#### Scenario: A seamstress opens the Studio
- **WHEN** a user with the seamstress role opens the Studio
- **THEN** she sees orders, production stages, fittings and her assigned work; prices, costs, rates and accounting are not shown

#### Scenario: After a restart
- **WHEN** a device that joined as a seamstress's is opened again
- **THEN** its role SHALL still be seamstress

#### Scenario: A second person on the owner's phone
- **WHEN** someone who was given no role opens the Studio on the owner's phone
- **THEN** no price, cost or payment SHALL be shown to them until the owner gives them a role that sees money

#### Scenario: The earlier owner is no longer on the phone
- **WHEN** a phone's Studio is its own, and the person who owned it is no longer one of the phone's people
- **THEN** whoever is alone on the phone, or the first who has no role yet, SHALL be its owner; a person with another role SHALL keep that role

### Requirement: Roles set on the approved devices page
The page of every approved device SHALL show its Studio role, what a role decides, and its safety code. The Studio's owner SHALL give, change and take away the role there, also before that device has opened the Studio. Everyone else SHALL see the role and who can change it. When the Studio is not in use or not shared here, the page SHALL say so and what to do. The list SHALL show each device's role.

#### Scenario: A role given beforehand
- **WHEN** the owner gives a device a role without money, and the device opens the Studio later
- **THEN** it SHALL be let in by itself with that role, the first time it asks

#### Scenario: A role that sees money
- **WHEN** a device with such a role given beforehand asks to join
- **THEN** it SHALL wait for the owner's tap, and the page SHALL show the same 6-digit safety code as the asking device

#### Scenario: Taken out
- **WHEN** the owner takes a device out, or removes it from the approved devices
- **THEN** the Studio SHALL get new keys, and that device SHALL get nothing new

#### Scenario: Not the owner
- **WHEN** someone who is not the Studio's owner opens a device's page
- **THEN** it SHALL show the role and the safety code, say that the owner changes roles on their own device, and offer no change

#### Scenario: The safety code
- **WHEN** a device has opened the shared Studio
- **THEN** its page on every device of the Studio SHALL show the same six digits that this device shows in Studio › Today, and say what to compare
