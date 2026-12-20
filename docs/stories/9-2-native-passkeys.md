# Story 9.2: Native app uses the web app's passkeys

Status: backlog

## Story
As someone who approved Face ID on the web app, I want the native app to use the same passkey, so I unlock the same
notes and need no second approval.

## Acceptance Criteria
1. Associated Domains `webcredentials:rvmendillo.github.io`; `apple-app-site-association` served at
   `https://rvmendillo.github.io/.well-known/` (the user-site repository) naming the app's Team ID and bundle id.
2. `ASAuthorizationPlatformPublicKeyCredentialProvider` with relying party `rvmendillo.github.io`, the PRF extension
   (iOS 18+) with the same salts as `js/faceid.js`, so the same vault entries open; the device key binding (1.24.0)
   kept with a Keychain key (this device only, not synced).
3. Needs a signed build with the user's Apple Developer Team ID (an unsigned IPA cannot use web credentials).

## Decision
"its nice if the swift rewrite could interact with the passkeys on web".
