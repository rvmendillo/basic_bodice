## MODIFIED Requirements

### Requirement: Revisions keep history
A revision SHALL make a new version and keep the earlier versions with their original calculations and chosen method. Each version SHALL be a record of its own: versions made on two devices are both kept, and a later draft with a number already taken gets the next one. A later material price change does not alter a saved quotation. Payment terms (default 50/30/20) and fittings (default 2) are editable per project.

#### Scenario: Price changes after quoting
- **WHEN** a material's price changes after a quotation was saved
- **THEN** the saved quotation and its calculation are unchanged

#### Scenario: Two revisions offline
- **WHEN** two devices each revise the same quotation offline, then sync
- **THEN** both revisions are kept, each with its own number

## ADDED Requirements

### Requirement: Completion, fittings and expiry
A quotation SHALL say its estimated completion, when given, and the number of fittings included. A sent quotation past its validity SHALL show as expired.

#### Scenario: Estimated completion
- **WHEN** the estimated completion is "6 weeks after the deposit" with three fittings
- **THEN** the PDF and the text say both

### Requirement: Names and long texts on the document
The PDF SHALL print names and words as they are typed, with their accents (ñ, é, š). When something typed has letters that the document's fonts do not have, the app SHALL say which, and not let the client find a "?". A long name, address or service SHALL stay in its column, on as many lines as it needs. The total SHALL stand on the same page as the line above it.

#### Scenario: A name with ñ
- **WHEN** a quotation for "María Peña" is opened as a PDF
- **THEN** it says María Peña

#### Scenario: Many services
- **WHEN** a quotation has so many services that the total would be the first line of page 2
- **THEN** the last service is on page 2 with it
