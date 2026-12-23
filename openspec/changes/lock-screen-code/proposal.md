## Why
Story 10.13 (docs/stories/10-13-lock-screen-code.md). The user asked: "ask authenticator code in lock screen if asked". Today only the class notes ask for the authenticator code, so the lock screen opens the app with Face ID alone, even for a way in that needs the code.

## What Changes
- When this device's way in needs the authenticator code, the lock screen shows **Authenticator code**.
- The code is checked right after Face ID, with the same face check (no second prompt). The notes then do not ask again in that session.

## Constitution check
- I: nothing of the notes is shown or stored by the check. The authenticator key is opened in memory only.
- II: covered by browser tests to 100%.
- IV: no new host or script.
- V: a second factor on the app lock when the owner chose one (fails closed: a wrong or missing code opens nothing).
- VI: no face data is involved.

## Impact
- `index.html`, `js/app.js`, `tests/e2e/run.mjs`, docs.
