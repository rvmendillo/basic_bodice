## Why
On the iPhone, native 1.5.0 had these problems:
- the Face ID scan's camera stayed black or stuck;
- a photo match's face shape was not the user's;
- the app never locked after the Home Screen;
- the app's screens showed before any lock;
- the Pattern screen looked worse than the web's.

The user asked to fix them all (story 9.10).

## What Changes
- **The scan:**
  - camera access is asked for first, and the session starts only once its view is on screen;
  - errors, interruptions and poor tracking are said plainly, with Try again;
  - camera frames are read with Accelerate;
  - the front view is kept after 3 steady frames, and the sides between 15° and 45°;
  - an arrow shows which way to turn;
  - a scanned face moves the head up to 12 mm (it was 4 mm), so the head takes the measured shape.
- **The match sheet** says that a photo gives the outline, and the scan the closest shape.
- **An app lock:**
  - Face ID or the iPhone's passcode, drawn as the first view;
  - a cover in the app switcher;
  - the app locks again after leaving, with "Lock after" (Immediately, 1 minute or 5 minutes).
- **The Pattern screen in the web's layout:**
  - a white sheet with a 1" grid;
  - back pieces blue and front pieces red, as in `js/draw.js`;
  - the legend;
  - the zoom bar;
  - the Labels and Grid switches;
  - the PDF and PNG get the same colours and grid.

## Impact
- Native app only (`ios/`).
- The web app is unchanged.
- Constitution VI holds: no camera frame is stored, and the lock keeps only its one setting.
