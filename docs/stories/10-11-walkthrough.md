# Story 10.11: An interactive walkthrough, with instructions

Status: in-progress

## Story
As someone new to the app, I want a short guided tour of the layout I use. It should show each control and wait for me to try it, or do it for me. I also want the same steps as written instructions, so I learn the app by using it.

The user asked: "add register on lock screen and maybe a walkthrough tips, instructions, and demo" and "make the walkthrough as interactive as possible" (the register part shipped in 1.36.1).

## Acceptance Criteria
1. At the first start on a device, a toast offers the tour of the current layout, once per layout. **About › Take the tour** runs it any time.
2. Each step rings one control and dims the rest. A card says what the control does, with "n of N", Back, Next (Done at the end) and ×; Escape ends the tour. The tour moves between screens itself.
3. **Interactive:** steps on the tabs and buttons that move between screens wait for your own tap, and the tour moves on when you make it. **Show me** makes that tap for you (the demo). The tour never changes your measurements, profiles or settings.
4. Each layout has its own tour: Dressmaker (10 steps: the switch, measurements, style, Draft, the pattern, Cut, the cutting table, clients) and Designer (8 steps: the switch, lookbook, 3D, fabric colours, Spec, grading, the spec sheet, Export).
5. **About › How to use** lists both tours' steps as instructions, with Take the tour.
6. Works in portrait and landscape: the card stays on screen and the ring follows the control. Focus goes to Next, the card's text is announced, targets are 44 px, axe-clean, and motion is reduced if the system asks. `js/tour.js` loads on first use, outside the shell budget. 100% lines and functions.

## Tasks
- [ ] `js/tour.js`: TOURS, tourOf, startTour, renderHelp (draft in the scratchpad `tour/`)
- [ ] `index.html`, `css/styles.css`: About › Take the tour and How to use; the help sheet; the tour's ring and card
- [ ] `js/app.js`: takeTour, openHelp, offerTour (`bodice.toured.v1`)
- [ ] `js/offline.js` or `sw.js`: tour.js cached with the on-demand files
- [ ] Tests (unit steps, browser tour), docs, 1.41.0
