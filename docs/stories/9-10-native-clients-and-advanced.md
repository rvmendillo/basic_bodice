# Story 9.10: Clients and Advanced in the native app

Status: in-progress

## Story
As a dressmaker using the native app, I want each client kept with their own measurements, style, next fitting and notes, and the web app's Advanced settings, so I can work for more than one person on my iPhone.

Decisions:
- The user asked: "i mean all features unimplemented" (all the web app's features the native app lacks) and "use bmad for new features as well". This is the second of nine parts, in the order the user was shown.
- The web's rules are ported (`js/profiles.js`), with goldens, as every other part of the native app ("Full Swift port").

## Acceptance Criteria
1. **Clients.** Measure › All clients lists every client with bust, waist and hip (a skirt: waist, hip and length). The next fitting comes first ("Fitting today", "in 4 days"), then the others by name; a past one says "Last fitting".
2. **Switching** shows that client's measurements, style, options, look and matched face. Each client keeps their own.
3. **New client with Size 8 values**, and **Duplicate**. A taken name becomes "Ana (2)". A copy does not take the fitting, the notes or the matched face.
4. **Delete**, with **Undo** until the list is left. The last client cannot be deleted. A deleted client's face goes with them.
5. **Fitting and notes:** a date, and notes up to 1000 characters.
6. **Share** makes the web's link (it opens in the web app), and a pasted link from either app shows its values first; **Add as a new client** saves them. A damaged link says which measurements are missing.
7. **Advanced:** the five curve settings with their limits and **Use standard curves**, the measurement table, and **Reset to Size 8** (asks first).
8. **Nothing lost.** The one profile of older versions becomes the first client, with their matched face. Clients that cannot be read yet (a locked iPhone) are never written over. A damaged file, new or old, is kept aside, and no face is deleted because of it.
9. Portrait and landscape; goldens from the web; CI `ios` green.

## Tasks (slices)
- [x] 9.10a: `BodiceKit/Clients.swift` (names, dates, order, share links) with goldens
- [x] 9.10b: the library file, its migration, and the model
- [x] 9.10c: Clients, Fitting and notes, Shared measurements, Advanced
- [x] 9.10d: a face per client
- [ ] 9.10e: a UI test with screenshots in both orientations; both BMAD reviews; docs; native 1.5.0 (build 7); CI green
