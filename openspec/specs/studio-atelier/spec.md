# studio-atelier Specification

## Purpose

The people and ideas of the TDR Studio: clients with their dated measurements, the design library, suppliers, and the Today page.

## Requirements

### Requirement: Clients and dated measurements
The Studio SHALL keep the client fields of story 11.0 §1B, and dated measurement sets with the §1C fields and custom fields, as they are taken in the Dressmaker. What is changed there SHALL stand as a new set with that day, and SHALL never overwrite an earlier one. An order SHALL keep the set it was made with. A set taken by mistake SHALL be put away and can be brought back. What counts now is the newest set that has a measurement.

#### Scenario: Measurements updated
- **WHEN** a client is measured again in the Dressmaker
- **THEN** the earlier set stays in the history with its date

#### Scenario: A set from last month
- **WHEN** a set with last month's date arrives and a newer one exists
- **THEN** it stands in the history at its date, and the drafting keeps the newer measurements

#### Scenario: Taken by mistake
- **WHEN** a set is put away
- **THEN** it no longer counts, and can be brought back

### Requirement: Design library and suppliers
The Studio SHALL keep designs with the §1D fields and categories, with or without a client, and with several encrypted sketches and photos each. The library SHALL be searched and filtered by category, and a design's details and photo can be taken into a quotation. Suppliers SHALL be kept with the §1H fields, can be changed, and open with their purchase history.

#### Scenario: A design with a sketch
- **WHEN** the owner saves a design with a sketch
- **THEN** the sketch is stored encrypted and shown with the design

#### Scenario: A design without a client
- **WHEN** a design is saved with no client
- **THEN** it is in the library, and can be used for any client's quotation

#### Scenario: Photos added on two devices
- **WHEN** two devices each add a photo to the same design offline, then sync
- **THEN** the design has both

### Requirement: Dashboard
The Studio SHALL show active clients, current quotations, pending approvals, active projects, low materials, recent purchases and outstanding balances. It SHALL name the materials at their reorder level, the fittings and deliveries of the next 14 days and the late ones, the balances that are late, and the latest purchases. Each SHALL open the place it is about. Each item is shown only to roles allowed to see it.

#### Scenario: Low stock
- **WHEN** a material falls to its reorder level
- **THEN** the dashboard names it under materials running low, and a tap opens the material

#### Scenario: A fitting next week
- **WHEN** a fitting has its next appointment in six days
- **THEN** Today shows it with its day and time, and a tap opens the order

### Requirement: One list of clients
The Dressmaker's clients and the Studio's SHALL be the same people, on every device and in every list, whichever tab is opened first. A client, a name or the day of the next fitting changed in either place SHALL show in the other. A measurement taken in the Dressmaker SHALL show in the Studio and on the other devices. It is the client's once somebody typed it: the class's sample, and what a style only begins with, SHALL NOT become a client's.

#### Scenario: Measured on the other phone
- **WHEN** a client's waist is measured on one phone, and both have synced
- **THEN** the client's profile on the other phone SHALL have the new waist, and the earlier measurements SHALL still be listed with their date

#### Scenario: A measurement nobody took
- **WHEN** a profile still has the app's default hip
- **THEN** the default SHALL NOT be recorded as the client's hip

#### Scenario: Straight to Orders
- **WHEN** a client was added in the Dressmaker, and Orders or Costing is opened before Clients
- **THEN** that client SHALL be there to choose

#### Scenario: A fitting moved in the Dressmaker
- **WHEN** an order has a fitting on Friday at 2 PM, and the client's next fitting is changed to Saturday in the Dressmaker
- **THEN** the order's appointment is on Saturday at 2 PM

### Requirement: The Studio fits an iPhone
Every line of the Studio SHALL fit the width of an iPhone. A long value SHALL go under its name, and a button SHALL stay where it can be tapped.

#### Scenario: Who owes what
- **WHEN** the Money tab is shown 390 pixels wide, in Safari or in Chrome
- **THEN** each order's amounts and Receive payment SHALL be inside the list, with nothing cut off at the side

### Requirement: Measured in one place
All of a client's measurements SHALL be typed in the Dressmaker, and the Studio SHALL have no field for one. A client's and an order's measurements SHALL lead to that client there, and back to the same page. The sets SHALL hold each measurement under its own name. The same measurement of the body SHALL be one, whatever each side calls it. One with another meaning SHALL never be taken for it: a length that a style is made to, or a child's measurement, stays apart.

#### Scenario: Measured again
- **WHEN** the person taps "Measure in the Dressmaker" on a client's page in the Studio, types a new waist, and taps ‹ Studio
- **THEN** the same page is shown with the new waist and its day, and the set before it stays in the list

#### Scenario: Typed in the Studio before 1.56.0
- **WHEN** a client's neck was typed in the Studio of an earlier version
- **THEN** the client's profile has it under More measurements, and the Studio shows it as before

#### Scenario: Taken out
- **WHEN** the neck is emptied in the Dressmaker
- **THEN** it is none of the client's measurements any more on every device, and the earlier set still says what it was

#### Scenario: Two names for one
- **WHEN** Waist-Hip Level is measured in the Dressmaker
- **THEN** the Studio shows it as Waist to hip

#### Scenario: A short sleeve
- **WHEN** a sleeve style is made to 9 inches in the Dressmaker
- **THEN** the client's own sleeve length stays as it was

### Requirement: The draft on the client's page
A client's page, and an order's measurements, SHALL show what the client has in the Dressmaker on this device: the garment and style with its drawing, how many steps are drafted, the fabric it needs at the usual widths, the notes and the materials of the spec sheet. Each SHALL open its place. Coming back, one is on the same page of the Studio.

#### Scenario: On with the draft
- **WHEN** the person taps the garment on the client's page
- **THEN** the Dressmaker opens at that client's steps

#### Scenario: No connection, and the style was never used
- **WHEN** the client's style cannot be loaded
- **THEN** the page opens all the same, and says that the draft needs a connection once

### Requirement: A client's draft on every device
In an organization, a client's profile in the Dressmaker and the Designer SHALL be the same on the devices of the owner, the designers and the pattern makers: garment, style, darts and curves, size for sale, steps done, notes, the spec sheet's materials, and the look. Nothing of a face SHALL be in it. The later change of a field SHALL stay, the earlier one SHALL be in the log. A step ticked off SHALL be no entry in the log.

#### Scenario: Begun on the iPhone, finished on the iPad
- **WHEN** a style is chosen and five steps are done on one device, and both have synced
- **THEN** the other opens that client with the same garment, style, notes and steps

#### Scenario: A face
- **WHEN** a profile with a matched face is synced
- **THEN** no device and no file has the face, its photo or its numbers, and the other device shows the person without it

#### Scenario: A role without designs
- **WHEN** a seamstress's or an accountant's device syncs
- **THEN** it does not open the drafts, and its own Dressmaker stays as it is
