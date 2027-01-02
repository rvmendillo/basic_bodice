# organization Specification

## Purpose

Which devices belong together: an organization has an ID and a name, and its devices share the Studio, the clients and their drafts online, each as far as its role goes. A device in none keeps to itself, and one can be in several that know nothing of each other.

## Requirements

### Requirement: An organization has an ID
Each organization SHALL have an ID of eight letters and figures without look-alikes. The Studio that is shared already SHALL get one by itself at its owner's next sync, with its records, devices and roles as they were. The ID SHALL be signed by the owner and SHALL never change. It SHALL be shown in the Studio's settings and on the Approved devices page, where it can be copied or sent. Knowing it SHALL give no access. An organization MAY have a name, which SHALL be sealed like its records.

#### Scenario: The Studio there is
- **WHEN** its owner's device syncs with this version for the first time
- **THEN** it has an ID, and every device of it goes on syncing without doing anything

#### Scenario: Somebody knows the ID
- **WHEN** a device types an ID that it was told
- **THEN** it can only ask, and reads nothing until the owner lets it in

#### Scenario: Written by someone else
- **WHEN** a device that is not the owner's writes another ID into the list
- **THEN** no device follows it, and the owner's next sync puts it right

### Requirement: A device in none keeps to itself
A device that is in no organization SHALL send its records and profiles nowhere but into its person's own backup. The Studio's settings SHALL say so, and offer to join an organization by its ID or to start one.

#### Scenario: Not in an organization
- **WHEN** an approved device in no organization records a client and a payment
- **THEN** neither is in any organization's files, and its person's own backup has both

#### Scenario: No such organization
- **WHEN** an ID is typed that no organization has
- **THEN** the app says so and sends nothing

### Requirement: Several organizations beside each other
Whoever has an approved device SHALL be able to start organizations and to join them, as many as they want. Each SHALL have its own branch, keys and owner, and on a device its own records and roles. One SHALL be open at a time, the same in the Studio, the Dressmaker and the Designer, and its name SHALL be on screen where there are several. Nothing of one SHALL be read by, or written to, another.

#### Scenario: A second atelier
- **WHEN** a friend with two approved devices starts an organization on one and joins with the other
- **THEN** those two share their records, and neither side sees anything of the first organization's

#### Scenario: An accountant of two ateliers
- **WHEN** a device that is in one organization joins another, and its person switches between them
- **THEN** each shows its own clients, orders, money and role, also in the Dressmaker, and neither has anything of the other in its files

### Requirement: Let in while nobody looked
A device that an owner gave a place SHALL find it by itself when its app is opened. With nothing of its own on it, it SHALL be in at once. Otherwise it SHALL say which organization and which role, and ask what comes along or whether to stay out. Before the answer nothing SHALL go there, nothing SHALL come from it, and its person's role here SHALL stay as it is.

#### Scenario: A new phone
- **WHEN** a device with no clients was approved with a role, and its app is opened
- **THEN** the organization's clients are there without a tap

#### Scenario: A phone with a business on it
- **WHEN** somebody lets in a device that has orders and money of its own
- **THEN** it goes on as before until its person has chosen

### Requirement: Two owners in one organization
An organization SHALL be able to have several owners. When a device joins with clients of its own, one that has the same name and the same measurements as a client there SHALL become one with it and belong to both, and any other SHALL stay beside it. Each client SHALL say whose it is: of the person who added it, until somebody changes that. Where clients are of several people, the list SHALL show all, one's own, or those in common.

#### Scenario: Different lists
- **WHEN** a second owner joins with ten clients, two of which the first one has too
- **THEN** both owners see all of them, the two only once, and each can list only their own, or the two

#### Scenario: Orders of another business
- **WHEN** a phone with orders or payments of its own is about to join
- **THEN** the app says how many there are and that they go into the same books, before anything is sent

### Requirement: What comes along is chosen
Before the clients of a device go to an organization, its person SHALL choose: all of them (chosen at first), only those both have, one by one, or nothing, which keeps what is here apart. Nothing SHALL be sent before. One that is not shared SHALL stay on this device only, with everything about it, in its Studio too. A client with orders, quotations or designs SHALL come along, and the list SHALL say why; also later, once there is one.

#### Scenario: A private client
- **WHEN** a person joins and unticks one client
- **THEN** no other device and no file of the organization has that client, its measurements or its name, in the log either

#### Scenario: Nothing of them is lost
- **WHEN** a client with a phone number, notes and two earlier sets of measurements stays on this phone
- **THEN** all of it is there as before, and only the log of the organization knows nothing of it

#### Scenario: Only those both have
- **WHEN** a second owner with ten clients, two of which the organization has too, chooses only those both have
- **THEN** the two become one with the organization's, the other eight stay on that phone only, and no file has them

#### Scenario: Kept apart
- **WHEN** a person joins with Nothing
- **THEN** the phone has both, what was there and the organization, and can switch between them

### Requirement: The choice can be changed
What of one's own clients is shared SHALL be changeable at any time, for all of them and for each. One that is taken back SHALL leave the other devices at their next sync and stay on this one. The app SHALL say before that it was shared already, and that an owner can bring it back from the Audit Log.

#### Scenario: From everything to those in common
- **WHEN** an owner who shared everything chooses only those both have
- **THEN** their other clients leave the organization and stay on that phone, except those with orders, which the app names

#### Scenario: Later
- **WHEN** the person opens that client in the Dressmaker and chooses to share it
- **THEN** it is on the other devices after the next sync

### Requirement: The organization's own settings stay
A device that joins SHALL take the prices, labor rates, production stages and closed books as the organization has them, and its own SHALL NOT change them. What belongs to an order SHALL be tied to it by its id, so that two orders with the same number stay apart.

#### Scenario: Another markup
- **WHEN** a device whose markup was changed joins an organization with another markup
- **THEN** every device goes on with the organization's

#### Scenario: The same number twice
- **WHEN** two businesses that each have an order 2026-001 become one
- **THEN** each order keeps its own payments and its own balance
