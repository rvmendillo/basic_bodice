# Story 12.1: The 3D view loads side by side

Status: in-progress (1.57.0)
Parent: epic 12, performance

## Story
As someone who opens the 3D view on a phone, I want to see the person sooner, and as the one who releases the app, I want its time limit to be met with room to spare.

The user asked (December 2026): "after everything improve performance". This part comes first: on 2 January 2027 GitHub's tests of a push that changed only notes failed, because the first 3D view took 8,146 ms where 8,000 are allowed. The versions before it were as slow. A release can be held up by that at any time.

## Today (1.56.0)
Measured on the published build, an iPhone 13 emulated with its CPU slowed 4 times and 9 Mbit/s:
- Its parts load one after another: three.js, the person's files, the saved face, then the worker that drapes with its own modules, then the body again (1.7 MB, a second time), and the hair last.
- Reading the body's file takes 0.8 s, most of it in one slow way to copy numbers.
- The face's 52 expression shapes are prepared for the graphics chip on every open. Most people never use one.
- The first picture comes up to 1.9 s after the view says that it is ready.

## Acceptance Criteria
1. Everything the first view needs loads at the same time; the draping starts as soon as the body and the saved face are there.
2. The body's file is downloaded once.
3. The expression shapes are prepared with the first expression. Smile, the sliders, the camera and Photo work as before.
4. The shaped body is the same, number for number. The draped cloth is the same to the eye: its seams are closed and nothing is inside the body, for every garment.
5. What does not load says so as before, and is tried again the next time. Of several failures the first one is said.
6. The time limit is kept at 8 s, and now counts until the picture is on the screen.

## Dev Notes
- `js/app.js` `open3D`, `draper`, `personBytes`, `personFiles`; `js/drapeworker.js` is given the body; `js/avatar.js` `floats`; `js/view3d.js` `expression`.
- The draping itself took about 2.2 s on a computer, and takes 0.8 s: flat lists in place of lists of lists, and plain square roots in place of `Math.hypot`. Its last digit differs from browser to browser, so the folds of a wide skirt were never the same in all of them. Compared for all 88 garments: 78 within 0.01 mm, and on five wide skirts the folds of the hem fall differently.
