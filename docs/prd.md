# Basic Bodice Block — PRD v1.1

## Goals
- Keep every v1.0 must-have unchanged: class-notes calculations, step-by-step drafting, exact-scale exports.
- Add nice-to-have features for people who draft for more than one person.
- Give the app a light brand identity.
- Make it production grade: resilient storage, safe updates, security hardening, accessibility, automated quality gates.

## Users
- Student following the class notes on an iPhone (primary).
- Dressmaker drafting blocks for several clients.
- Teacher or classmate receiving shared measurements.

## Functional requirements
- FR1 Profiles: several named measurement sets; switch, new from Size 8, duplicate, rename, delete with undo. Each keeps its own rounding, dart option and step checkmarks.
- FR2 Share: share a profile as a link; opening it previews the values and adds a profile only after confirmation.
- FR3 Units: fields also accept centimetres ("90 cm", "900 mm") and inch marks ("35.5 in", `35 4/8"`). Drafting stays in inches.
- FR4 Outline view: a Guides switch hides construction guides and their labels, on screen and in every pattern export.
- FR5 Install help: iPhone Safari gets a dismissible Add to Home Screen hint; browsers with install prompts get an Install button.
- FR6 Updates: when a new version takes over, the app offers to reload.
- FR7 Branding: logo, icons, splash screens, About sheet, branded exports, social preview.
- FR8 Paper size and the Labels, Grid and Guides switches persist.

## Non-functional requirements
- NFR1 Correctness: every handwritten value still matches (unit tests).
- NFR2 Resilience: start never fails on missing, full or corrupt storage; corrupt data falls back field by field. Measurements outside 1–120 in are rejected with a message.
- NFR3 Security: strict Content-Security-Policy; all user and shared text escaped; shared links validated.
- NFR4 Accessibility: axe reports no violations on any view or sheet; keyboard and VoiceOver usable.
- NFR5 Offline after first visit.
- NFR6 Lint, unit and browser tests run in CI on every push; deploy only after they pass.
- NFR7 Privacy: no analytics, no network calls except loading the app.

## Out of scope
Other sizes' sample values, measuring instructions, seam allowance, sleeves/skirts (notes unfinished).
