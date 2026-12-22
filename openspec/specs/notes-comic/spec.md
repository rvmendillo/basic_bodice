# notes-comic Specification

## Purpose

TBD - created by archiving change add-comic-storyline. Update Purpose after archive.

## Requirements

### Requirement: The comic tells an animated story
The comic SHALL tell a story across the chapters, with a scene for each chapter and animated characters, while the steps keep the notes' own numbers.

#### Scenario: A chapter's first page
- **WHEN** the reader opens the first page of a chapter in the comic
- **THEN** the chapter's opening story scene SHALL come before the page's dialogue, over the chapter's backdrop

#### Scenario: Reduce Motion
- **WHEN** the device asks for reduced motion
- **THEN** the panels and characters SHALL not animate
