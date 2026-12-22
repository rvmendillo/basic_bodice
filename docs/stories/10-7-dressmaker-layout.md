# Story 10.7: The dressmaker's layout: Clients, Measure, Draft, Cut

Status: in-progress

## Story
As a dressmaker, I want the app laid out the way I work (my clients, their measurements, drafting, cutting), with the cutting list, the fabric I need and a cutting-table mode, so that I can go from a client to cut cloth without hunting for things.

## Acceptance Criteria
1. The tab bar is Clients, Measure, Draft, Cut (the user's pick: one switch, two layouts; the Designer layout and the switch follow in 1.40.0). Draft is the step checklist with the pattern one tap away (Draft stays selected on the pattern); Cut holds the cutting list, the fabric and the exports (Cut stays selected on Export). The app still opens on Measure; links (#measure, #steps, #pattern, #export, #clients, #cut) open their screens.
2. Clients: every profile as a client, the next fitting first (date and "in N days", today, or the last fitting), with bust, waist and hip; a fitting date and notes (up to 1000 characters) per client, kept with the profile (encrypted with the app lock, in backups); tapping a client opens their measurements; New client.
3. Cut: the cutting list (piece, how many, on the fold, size), the pieces laid on fabric folded selvage to selvage (grain along the length, on-fold pieces against the fold, no turning), for 45", 54" or 60" fabric; the length needed plus 10% for shrinkage and matching, rounded up to 1/8 yard, in yards and metres; a piece wider than the folded fabric says so.
4. Cutting-table mode: full screen, one step at a time in large type (the numbers in eighths), the pattern at that step beside it in landscape, Back, Drafted ✓ and Next (← → keys too), the screen kept awake while it is open (Wake Lock, where the browser has it).
5. Step checkmarks stay per profile (as before). Portrait and landscape, 44 px targets, axe-clean; 100% lines and functions.
