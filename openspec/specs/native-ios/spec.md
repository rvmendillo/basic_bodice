# native-ios Specification

## Purpose

The native iOS app: drafting equal to the web engine, and the class notes opened with the app's own Face ID key, approved on the web like any device.

## Requirements

### Requirement: The native app joins as its own device
The native app SHALL make its own key, used only with Face ID, and SHALL ask to join with a registration request in the web app's format. An approved device SHALL approve it like any other device.

#### Scenario: Register and approve
- **WHEN** the native app's request code is approved on an approved device and published
- **THEN** the native app SHALL open the class notes with Face ID

### Requirement: Native notes stay private
The native app SHALL keep only the encrypted files on the iPhone, and SHALL keep the key to the notes in memory only, dropped when the app leaves the foreground.

#### Scenario: Approval removed
- **WHEN** the native app's entry is removed on the web and the app refreshes
- **THEN** the app SHALL say it is no longer approved and show no notes

### Requirement: Native styles equal to the web
The native app SHALL draft every style of the web app with the same pieces, steps and allowances, to 1e-9".

#### Scenario: A style at a size
- **WHEN** a style is drafted at sizes 8 and 16, with or without seam allowance
- **THEN** its pieces, steps and allowances SHALL equal the web engine's golden files

### Requirement: A style's own measurements are kept
The native app SHALL keep a style's own measurements with the profile, and older profiles without them SHALL still open.

#### Scenario: An older profile
- **WHEN** a profile saved before the styles opens
- **THEN** it SHALL open with the defaults of each style's own measurements

### Requirement: Styles in the native app
The native app SHALL let the user choose any style in Measure › Style, show its own measurements, its steps after the block's and its pieces on Pattern, and export them as PDF, PNG and DXF-AAMA, in portrait and landscape.

#### Scenario: Choosing a style
- **WHEN** a style is chosen in Measure › Style
- **THEN** Steps, Pattern and Export SHALL show and export that style's pieces

#### Scenario: Outlines and DXF equal the web
- **WHEN** a style is drafted with seam allowance
- **THEN** its sewing and cutting outlines, and its DXF for one style of each family, SHALL equal the web engine's
