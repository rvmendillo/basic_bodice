# Design

## Context
- `profile.json` holds one profile; the matched face is kept under the fixed name `me`.
- The web's rules are in `js/profiles.js`.

## Goals / Non-Goals

**Goals:**
- The web's clients and Advanced, with the same names, order, limits and links.

**Non-Goals:**
- A Clients tab, the brand and the tour: part 9. Step ticks: story 9.11. Backups and the app lock: part 8.
- Opening the app from a share link: a link to the website needs an Apple Team ID, so a link is pasted.

## Decisions
- **One file, `clients.json`,** with complete file protection. The old profile's id is `me`, so its face stays theirs. The old file goes only after the clients are saved.
- **Three answers from `load`:** the clients kept, a fresh start, or "not readable yet". Only the first may delete the faces of clients who are gone. The last saves nothing until a read succeeds.
- **A damaged file** moves to `clients-damaged.json`.
- **Ids** may only hold lower-case letters, digits and dashes, because they name files.
- **Undo** lasts while the list is on screen. The deleted client's face goes when Undo does; if the app closes first, it goes at the next start.
- **Order by name** uses the iPhone's language, as the web uses the browser's.

## Risks / Trade-offs
- A share link carries the measurements in the link itself, as on the web; the screen says so.
- A client's notes are protected by the iPhone's own file protection, not yet by an app lock (part 8).
