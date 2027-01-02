# Set-up, hosting, services and costs

## For the owner
1. Open <https://rvmendillo.github.io/basic_bodice/> in Safari, tap Share, then **Add to Home Screen**.
2. Choose **Studio** in the switch. You are its owner. It works right away, without a connection and without an account.
3. **Settings**: look at the rates, the percentages and the stages. They begin as in your specification.
4. To use it on a second device: keep a GitHub token in About › **Publishing** (shared with every approved device), then Studio › Settings › first line › **Start an organization**. Each further device is approved on the Approved devices page, where it also gets its role ([user guide](../user-guide.md#the-studio-on-several-devices)).
5. Save a [backup](backup.md).

## Hosting
- **The app** is a folder of files on GitHub Pages, built and published by GitHub Actions after every test has passed ([deploy](../deploy.md)). Any web server with https can host the same folder (`_site`).
- **The Studio's data** is not on a server: it is on the devices, and encrypted in the repository when it is shared: on the branch `studio-data`, and on `org-…` for each further organization.
- **No server of its own, no database service, no login service.**

## Services and what they cost
| Service | For | Cost |
|---|---|---|
| GitHub (public repository, Pages, Actions) | The app, its tests and publishing; the sync; the Studio render | Free |
| Meta (Facebook, Messenger) | Not used. Messages go through the phone's share sheet | – |
| An accountant | Reviewing the books before they are relied on for tax | Yours to agree |

A GitHub token is free. It lets a device write to this repository: [what it may do and how to revoke it](../security.md).

## What is yours
- **The source code:** this repository, in your GitHub account.
- **The owner's account:** the Owner role, on your device, and your backup.
- **The data:** every table as CSV and everything as JSON, at any time, without asking anyone.

## For a developer
```bash
git clone https://github.com/rvmendillo/basic_bodice.git && cd basic_bodice && npm ci
```
```bash
npm run check
```
Open `index.html` through any static server. There is no build step while developing. How the parts fit: [architecture](../architecture.md); the records: [data](data.md); the tests: [testing](../testing.md).
