# Story 9.10: Native 1.5.1, the face scan working, the app lock first, and the Pattern screen as on the web

Status: in-review

## Story
The user found these problems on the iPhone with 1.5.0:
- the scan camera was black or stuck;
- the photo face shape was not theirs;
- there was no lock after the Home Screen;
- the screens showed before the lock;
- the Pattern screen was worse than the web's.

As a dressmaker, I want the scan to work, the app locked first and after I leave, and the pattern drawn as on the web.

## Acceptance criteria
1. The scan asks for the camera first, shows the camera, says what is wrong (with Try again), and ticks the front and both sides.
2. A scanned face moves the head up to 12 mm onto the measured shape.
3. A photo match says that the scan gives the closest shape.
4. On launch, the first view is the lock (Face ID or the passcode). The app switcher shows a cover. Back after "Lock after" (Immediately by default), the app is locked.
5. Pattern: white sheet, 1" grid, back blue, front red, legend, zoom bar, Labels and Grid switches. The PDF and PNG use the same colours.

Plan: `_bmad-output/plan-9-10-native-scan-lock-pattern.md`. OpenSpec: `fix-native-scan-lock-pattern`.
