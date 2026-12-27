# Design

## Context
GitHub Pages sends `cache-control: max-age=600` and offers no other header. The worker of a page is fetched past that cache, everything else is not. `rvmendillo.github.io` is one origin for all of the owner's sites. An iPhone does not tell a web page about Wi-Fi.

## Goals / Non-Goals

**Goals:** one whole version at a time; no lost work; no notice without a reason; every older version arrives here.

**Non-Goals:** updating in the background while the app is closed (iOS does not run a web app then); a signature over the build (the host is already trusted to serve `sw.js` itself).

## Decisions
- **Hashes in `sw.js`, written by the build.** The browser always fetches the worker fresh, so its list is the one trustworthy statement of what the version is. A mismatch is fetched again with `cache: 'reload'`; if it still differs, the install fails and the old version stays. Rejected: a query string per version (every import would have to be rewritten), and trusting the version number (the bug).
- **Phone first.** Rejected: network first, as before. It mixed versions when the network failed half-way, and waited on a slow network.
- **The page decides when, the worker obeys.** The worker answers `version` and `take-over`; `js/update.js` holds the rules as pure functions of the moment, so they are unit-tested. Rejected: `skipWaiting` always (it swaps code under a running page).
- **Over a version before 1.54 the worker takes over at once.** Those pages do not know the message. Their code was read from the network when opened, so nothing they still load is missing; a file that changed is answered from the page's own version or refused.
- **Once a session per version**, kept in `sessionStorage`: a version that does not start cannot loop.

## Risks / Trade-offs
- An app opened again within 10 minutes of a release may run the old version once more: the page itself comes from the browser's copy. It cannot be avoided on this host.
- A build published by hand without the script has no hashes: every file is then fetched fresh, as in the source tree.
