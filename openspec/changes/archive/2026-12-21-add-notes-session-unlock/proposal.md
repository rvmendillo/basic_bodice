## Why
Story 8.7: after the app lock, the notes asked again on later opens; with no app lock they must always ask.

## What Changes
- Keep the notes key in memory for the app-lock session (locked users only); open users always authenticate.

## Impact
- `js/app.js` (notes unlock, lock screen), e2e, docs.
