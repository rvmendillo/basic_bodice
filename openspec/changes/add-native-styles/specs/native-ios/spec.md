## ADDED Requirements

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
