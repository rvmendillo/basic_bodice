# Design

## Context
Profiles belong to a device and a person; the Studio's clients are shared. `people.js` links them, and copies names and three measurements from the side that changed.

## Decisions
- **Keys.** A set keeps a drafting measurement under the drafting's own key (`neckline`), one that a style adds as `draft:cuff`. Seven are the Studio's own: bust, waist, hip, waist to hip (the drafting's waist-hip level), crotch depth (riser), waist to knee (two styles' names for it). A sleeve's length is not the arm's, and the floor length of a skirt not the waist to floor: a person shortens them for a style. A children's style keeps the child's measurements apart, or trying one on an adult's profile would change that adult.
- **One place to measure.** Two forms for one thing made the person choose, and the Studio's could not draw what was typed. So the Dressmaker has all of them. Its others are in the profile's `body`, apart from `m`, because the drafting must not meet a key it does not know (its `sleeveLength` is a made-to length, the body's is another). Two of them are also the drafting's (riser, waist to knee) and stay in `m`. Rejected: a Studio form filled in from the Dressmaker, or one that changes only the Studio; the owner was asked and chose this.
- **Taken out** is said once: the set of that day has the measurement as `null`, so that the other devices take it out too. A profile from an older backup that merely lacks it takes nothing out.
- **Starting values are nobody's.** The profile notes which measurements somebody typed (`taken`). For a profile from before, which did not note that, one that is not as the drafting begins counts. Until 1.55 a changed waist made the sample's bust and hip the client's too.
- **Units.** A set is in inches, or in centimetres when everything in it is. 1 in is 127/50 cm exactly.
- **The fitting** is an order's (the last appointment arranged in it) or the client's own (`client.fitting`). The client's next one is the first of all. Changed in the Dressmaker, it moves the appointment it was. A day that is over changes nothing.
- **A draft is worked out when it is shown,** from the profile on this device, and kept nowhere. Without the styles' drafting code (never loaded, offline) the page says so.
- **When both sides are brought together:** before a page is drawn, if a profile here or a client, set, order or fitting changed. Rejected: after each save in each screen, because the next screen forgets it.

## Risks / Trade-offs
- On the first start with 1.56.0 each client whose profile has other measurements gets one more dated set, with today's date. It says that it comes from the Dressmaker.
