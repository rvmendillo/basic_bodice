# studio-roles Specification

## Purpose

Who may see and do what in the TDR Studio: six roles, how a device gets and loses one, and the separate key for everything about money.

## Requirements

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

### Requirement: Finance data sealed by role
Costs, purchase prices, labor rates, markups, prices, payments and accounting SHALL be encrypted with a separate finance key, wrapped only for the devices of owner/admin and accounting staff users. Hiding is not left to the screen.
#### Scenario: A device without finance access
- **WHEN** a production assistant's device syncs
- **THEN** it receives the finance records only as ciphertext it cannot open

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

### Requirement: The owner's word
The list of devices, their keys and roles, the roles given beforehand, the backups and the sealed keys SHALL be signed by the owner. A device SHALL NOT follow a list that the owner it knows did not sign, or an older one. It SHALL keep what it has and say so. The owner's next sync SHALL put the list right.

#### Scenario: A role changed by someone else
- **WHEN** a device that is not the owner's writes itself another role in the list
- **THEN** no device SHALL follow it, and the owner's next sync SHALL restore the owner's list

#### Scenario: The list is deleted
- **WHEN** the files are deleted from GitHub
- **THEN** the owner's Sync now SHALL put the list back, and each device SHALL send again what it alone still has

#### Scenario: Started again by another device
- **WHEN** the list was made anew by another owner
- **THEN** each person SHALL be asked, and nothing SHALL change until they answer

#### Scenario: A Studio from before 1.54
- **WHEN** the owner's device syncs for the first time after updating
- **THEN** the list SHALL be signed, with every device, role and record as it was

### Requirement: Work assigned to a person
An order SHALL be assigned to one or more people by name. Each app user with such a name SHALL see it on Today as assigned to them.

#### Scenario: A seamstress's work
- **WHEN** an order is assigned to Lina and Lina opens the Studio
- **THEN** Today shows that order under "Assigned to you", with its stage and delivery date

### Requirement: What each role opens
The owner and accounting SHALL have the tabs Dashboard, Sales, Expenses, Reports and Atelier. Designer and pattern maker SHALL have Today, Clients and Orders; seamstress and assistant Today and Orders, without money. Accounting SHALL open customers, with their contact, measurements and fittings, and SHALL NOT open designs or record measurements. Which tabs and pages a person has SHALL follow from their role alone.

#### Scenario: Accounting opens a customer
- **WHEN** someone with the accounting role opens Sales › Customers and taps a customer
- **THEN** they see the contact, invoices, payments, estimates, measurements and fittings, and no design

#### Scenario: A role without money
- **WHEN** a seamstress opens the Studio
- **THEN** it has Today and Orders as before, and no page of the other layout opens

### Requirement: A role given with the approval
The owner SHALL be able to give a device its role while approving it. The device's key SHALL then be taken from the request whose safety code was compared. That key SHALL be kept in the list under the owner's signature, also when the device gets no role yet.

#### Scenario: A role later
- **WHEN** the owner gives a role to a device that was approved for its own backup only
- **THEN** it is in the organization at its next sync, without asking and without another code

#### Scenario: Another key under its name
- **WHEN** someone asks to join in that device's name with another key
- **THEN** that request waits for the owner's tap and shows its own safety code
