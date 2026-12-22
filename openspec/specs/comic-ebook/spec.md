# comic-ebook Specification

## Purpose

The comic mode of the notes ebook: the steps told as speech bubbles with their own voices.

## Requirements

### Requirement: Comic mode
The notes ebook SHALL offer a Comic mode that shows each page as panels with Tala and the student in speech bubbles.

#### Scenario: Fallback dialogue
- **WHEN** a page has no sealed dialogue
- **THEN** the student SHALL ask the page title and Tala SHALL read the page text sentence by sentence

#### Scenario: Two voices
- **WHEN** the user taps Play on a comic page with sealed voice items
- **THEN** each bubble SHALL play in order in its character's voice
