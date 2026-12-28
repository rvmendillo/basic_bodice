# Story 10.14: A new version arrives by itself, whole, whichever version the phone has now

Status: done (1.54.0, 28 December 2026)

## Story
As someone who uses the app every day, I want a new version to download and start by itself, at a moment that loses nothing, whichever version my phone has now. I never want half of one version with half of another, and I want to hear about an update only when there is one.

The user asked: "is download and update automatically inclusive of the app version?" (answer: "Apply it automatically"), "dont show update when theres no really update", "is autoupdate working for older versions?" and "make it in by default".

## Cause
GitHub Pages tells every browser to keep each file for 10 minutes. The worker before 1.54 fetched and stored files through that copy, and trusted the version number alone. So:
1. Opened within 10 minutes of a release, it kept old files under the new version's name, and nothing replaced them until the next version.
2. With automatic updating off, the second return to the app restarted it without asking.
3. A restart did not look at half-typed forms, a sync or a download that was running.
4. The cleanup deleted every cache it did not know. All of the owner's Pages sites share one origin, so it could delete another site's.
5. The first start without internet failed on the list of approved devices, when that file was not stored yet.

## Acceptance Criteria
1. The published build lists the start of every file's SHA-256 in `sw.js`. A file is stored only when its bytes match; a stale copy is fetched again past the browser's cache. A version is installed whole, or not at all: the version in use stays.
2. The app always opens from the phone first, in one version, online or offline.
3. A new version downloads in the background and waits. It starts by itself (the default) at a good moment: just after opening, on the lock screen, back after a minute away, or after ten minutes untouched. It never starts while a sheet is open, a form is half typed, a registration request is shown, the notes are open, or something is being published, synced or downloaded. A person with a lock is not made to unlock twice for it.
4. The restart waits until the new version has taken over; on a slow phone the old one may still be busy, and a restart before that would open it again. It starts by itself at most once a session for a version. If that did not work, or automatic updating is off, a Restart button is offered instead.
5. Nothing is said when there is no newer version. The same version published again is taken over in silence.
6. About › Updates: **Update automatically** (on unless switched off), **Check for updates**, and **Restart now into the new version** when one waits. The larger downloads have their own switch, **Keep everything downloaded** (off unless switched on): about 115 MB, and an iPhone does not tell a web app whether it is on Wi-Fi.
7. Any older version reaches this one. Over a version before 1.54 the new worker takes over at once, because those do not know how to ask it to.
8. Only the app's own caches are ever deleted.
9. A file that changed under a running page is never mixed in: code is always from the page's own version.
10. Tests: `tests/sw.test.mjs` runs the real worker against made-up servers (stale copies, a cut download, a wrong file, another site's cache, a version before 1.54); `tests/update.test.mjs` the moments; `tests/e2e/update.mjs` a real browser from 1.53.1 to this version and from this version to a test one. By hand, before release: real old builds (1.22.0 to 1.53.1) behind a server that caches for 10 minutes.

## Tasks
- [x] `scripts/build-pages.mjs`: file hashes and a build mark written into `sw.js`
- [x] `sw.js`: hashes, install whole or not at all, phone first, wait and take over, only its own caches
- [x] `js/update.js`: the moments, once a session, the offer, what to say
- [x] `js/app.js`, `index.html`: About › Updates, the moment (half typed, running), the downloads switch apart
- [x] Tests, docs, version 1.54.0

## Dev Notes
- Versions before 1.54 fetch from the network first when opened, so an online opening already gets the newest files. Only their notice and restart depended on the version number.
- An app opened again within 10 minutes of a release may still run the old version once: its page comes from the browser's own copy. The next opening has the new one.
