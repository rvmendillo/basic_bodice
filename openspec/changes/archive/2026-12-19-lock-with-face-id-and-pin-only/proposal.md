## Why
User request: "allow autolock on home page even without passphrase and using the existing face id and pin only", with a backup file as the fallback. Constitution: I, V.

## What Changes
- The app lock accepts Face ID alone, or Face ID plus a PIN, with no passphrase
- The launch screen shows a PIN field for such a lock
- Setting it up warns that only a backup restores the profiles if Face ID is lost

## Impact
js/applock.js, js/app.js, index.html, docs, tests.
