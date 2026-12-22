## Why
Story 10.9 (docs/stories/10-9-publish-from-app.md). The user asked: "is it possible to add a github token so the users can auto push"; their answer was "Token for this repo". Today an approval is downloaded and sent to Claude to publish, so a new device waits for that.

## What Changes
- About › Publishing: each publisher pastes their own fine-grained token (this repository, Contents: Read and write, an expiry). It is kept encrypted under this device's own key and the person's app lock key, never in the code, repository or CI.
- Class notes › Publish now: commits the users file (ciphertext of the ways in) to the source branch and to gh-pages through the GitHub REST API. It is refused if the file changed on GitHub since the notes were opened.
- CSP `connect-src` adds `https://api.github.com`. `scripts/deploy-pages.sh` refuses to deploy a users file older than origin's.

## Constitution check
- I: only the encrypted users file is committed; nothing of the notes is ever plain.
- II: `js/publish.js` and the app wiring are tested to 100%.
- IV: there are no third-party scripts. CSP still holds: one more `connect-src` host, used only on the person's tap.
- V: AES-256-GCM through HKDF from the device key and the lock key. The token is least privilege (fine-grained, one repository); classic tokens are refused. A stale base is refused before anything is written (fails closed).
- VI: no face data is involved.

## Impact
- `js/publish.js` (new), `js/app.js`, `js/offline.js`, `index.html`, `scripts/deploy-pages.sh`, tests, docs.
