# Story 10.9: Publish from the app with your own GitHub token

Status: done

## Story
As a publisher of the class notes (the owner, or someone the owner trusts), I want to publish an approval from the app with my own GitHub token, so that a new device works within a minute without downloading the users file and sending it to be published.

The user asked: "is it possible to add a github token so the users can auto push". Answer: "Token for this repo".

## Acceptance Criteria
1. About › Publishing takes a fine-grained token (`github_pat_…`). A classic token (`ghp_…`) is refused because it reaches every repository of its owner. The token is kept encrypted (AES-256-GCM) under a key from this device's own non-extractable key and the app lock key of the person who saved it. A copy of the storage opens nothing on another device, and the token opens only while that person is in. Saving needs the app lock on. "Forget the token" removes it, and so does removing that person from the device.
2. With a token kept for the person who is in, each change to the users file (vault v4) publishes itself ("auto push"). The app commits `notes/users.enc.json` (ciphertext only) to the default branch (the source) and to `gh-pages` (the live site) through the GitHub REST API. If publishing fails, or a change waits from before, Class notes › Publish now retries, and the download stays. The token goes only to `api.github.com` (CSP `connect-src`).
3. Publishing a change based on an older users file is refused before anything is written, so it cannot overwrite someone else's publish. The git blob SHA of the file the notes were opened from must match the file on both branches. Each refusal from GitHub says what to do: 401 (expired or revoked), 403 (no Contents write), 404 (another repository), 409/422 (published at the same time), and offline.
4. The token is never in the code, the repository, CI, logs, a backup or an export. The help text says to make the token for this repository only, with Contents: Read and write and an expiry. It also warns that anyone who gets the token could change the app itself, and says to revoke the token on GitHub at once if the phone is lost.
5. `scripts/deploy-pages.sh` refuses to deploy when the local `notes/users.enc.json` differs from the one on `origin`. A publish from the app is never overwritten by an older deploy.
6. Tests: unit tests (`js/publish.js` with a mocked `fetch`: repository, token, encryption, both branches, conflict, refusals) and browser tests (a mocked `api.github.com`: save, refuse, publish, conflict, forget). 100% of lines and functions.

## Tasks
- [x] `js/publish.js`: repoOf, cleanToken (fine-grained only), saveToken/loadToken/hasToken/forgetToken per user (device key + K), gitBlobSha, publishUsers (base check, both branches), githubMessage
- [x] `index.html`: `<meta name="github-repo">`, CSP `connect-src https://api.github.com`, About › Publishing, Class notes › Publish now
- [x] `js/app.js`: the base users file kept when the notes open; Publish now; About › Publishing; a removed person's token forgotten
- [x] `js/offline.js`: `js/publish.js` in the notes package
- [x] `scripts/deploy-pages.sh`: refuse a users file that differs from origin's
- [x] Tests, docs (user guide, security, decisions, CHANGELOG), version 1.39.2

## Dev Notes
- GitHub REST API: `GET /repos/{owner}/{repo}` (default branch), `GET /repos/{owner}/{repo}/contents/notes/users.enc.json?ref=…` (sha), `PUT …/contents/notes/users.enc.json` with `{ message, content (base64), branch, sha }`. CORS is allowed for authenticated requests.
- The git blob SHA is SHA-1 of `blob <length>\0<bytes>`. GitHub also refuses a PUT whose `sha` is not the current one (409), which covers a race between the check and the write.
- K is the open person's raw data key (`curK`, in memory only while they are in). Token key: HKDF-SHA-256(ikm = K, salt = bits from the device key, info = "Basic Bodice Block GitHub token v1" + the person's id).
- Security (OWASP): A01 (least privilege: fine-grained, this repository, Contents only), A02 and Mobile M1 (no hard-coded credentials; encrypted at rest; bound to the device and the person), A04 (conflicts refused before any write; fail closed), A08 (only ciphertext of the ways in is committed).
