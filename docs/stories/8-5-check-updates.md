# Story 8.5: Check for updates

Status: done

## Story
As a user of the installed app, I want a "Check for updates" button so I can get the newest version when I choose.

## Acceptance Criteria
1. About has a "Check for updates" button with a status line (`aria-live="polite"`), 44 px target, portrait and landscape.
2. Tapping it asks the service worker to update. When a new worker installs, it says "Downloading the new version…" and the existing "A new version is ready. Reload" toast follows.
3. With no new worker, it compares the version on the server (`js/version.js`, not cached) with the running one: newer gives "Version X is available" and a Reload button; the same gives "You have the latest version (X)" and still offers Reload (refresh).
4. Offline or on error, the button still works: it says "Offline: you have version X saved on this device." and offers Reload, which reloads the app from the device (the button is the visible way to refresh).
5. Without a service worker: "Reload the page to get the latest version."
6. The button is disabled while checking. Tests keep 100% coverage.
