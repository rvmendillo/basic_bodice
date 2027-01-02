# fitting-3d

## ADDED Requirements

### Requirement: The first 3D view comes quickly
The system SHALL load what the 3D view needs side by side, and SHALL download the person's body once. It SHALL prepare the face's expression shapes only when an expression is first used. On an emulated iPhone 13 with the CPU slowed 4 times and 9 Mbit/s, the first view SHALL be drawn within 8 seconds.

#### Scenario: The first view
- **WHEN** the 3D view is opened for the first time
- **THEN** the body's file is asked for once, and the draping begins while three.js still loads

#### Scenario: An expression
- **WHEN** the user picks Smile, moves a face slider or opens Photo with a kept expression
- **THEN** the face moves, and a face that never had an expression has no shapes prepared

#### Scenario: A part does not load
- **WHEN** three.js, a file of the person or the worker does not load
- **THEN** the view says why in words, and opening it again tries everything again
