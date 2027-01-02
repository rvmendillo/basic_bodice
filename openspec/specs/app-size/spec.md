# app-size Specification

## Purpose

What the app downloads and keeps: every file at the smallest size that keeps its quality, everything available offline on request, and the time and size budgets the app must stay within on a slow phone.

## Requirements

### Requirement: Smallest files at full quality
The system SHALL deliver every file at the smallest size that keeps its quality: minified code and markup on the published site, no repository-only files there, vendor bundles holding only what the app uses, speech in Opus at 16 kbps mono (speech-tuned) in MP4, and large engines downloaded only on demand.

#### Scenario: Published site
- **WHEN** the site is published
- **THEN** it holds only the files the app serves, minified, and the app works exactly as from the repository

### Requirement: Everything offline on request
The system SHALL let the user store every file the app can download (the CAD engines and the encrypted notes) for offline use in one step, showing progress and the space used, and SHALL then run the Full CAD check and open the notes with no internet.

#### Scenario: Download everything
- **WHEN** the user taps Download everything for offline and later loses the connection
- **THEN** the Full CAD check runs and the notes open offline

### Requirement: Performance budgets
The system SHALL keep within its performance budgets on an emulated iPhone with a 4x slower CPU: first contentful paint within 1.8 s, largest within 2.5 s, first load within 300 KB gzipped, and a changed measurement drafted, checked and drawn within 300 ms.

#### Scenario: A slow phone
- **WHEN** the published build loads on the emulated, slowed iPhone
- **THEN** every budget holds

### Requirement: The page keeps the device scale
The system SHALL keep the page at the device's own scale: no pinch or double-tap zoom and no zoom when a field gets focus, while the pattern and the 3D view keep their own pinch zoom.

#### Scenario: Pinch on the page
- **WHEN** the user pinches outside the pattern and the 3D view
- **THEN** the page does not zoom

### Requirement: The app shell within its budget
The system SHALL keep the files cached at install (the app shell) within 520 KB gzipped, as published. The shell SHALL hold every module of the app, so that a version is always whole on the device, and an update SHALL download only the files that changed. Files that only the installation itself needs, such as the large icons, SHALL NOT be in it.

#### Scenario: A feature added
- **WHEN** the published build is measured
- **THEN** the app shell SHALL be at most 520 KB gzipped
