# Story 8.7: The app lock opens the notes; no lock means the notes ask

Status: in-progress

## Story
As a user who unlocked the app at the lock screen, I don't want to authenticate again for the typed notes. As a user without an app lock, I want the notes to still ask for authentication.

## Acceptance Criteria
1. A user who got in through the app lock (Face ID with PIN, or passphrase) opens the class notes without being asked, every time during that app session, not only the first time. The notes key is kept only in memory and is dropped when the app locks again (the reload after the hidden timeout, or switching users).
2. If the startup unlock cannot open the notes (for example, a lock passkey that is not an approved notes device), the notes ask once as usual. After that they open without asking for the rest of the session.
3. A user with no app lock (an open user, or no users at all) is always asked to authenticate for the notes. No notes key is kept between opens.
4. Closing the notes sheet still clears the typed notes and photos from the page (`lockNotes`); only the key is kept, and only for locked users.
5. Tests cover both cases (locked user: second open without asking; open user: asked each time). 100% coverage.
