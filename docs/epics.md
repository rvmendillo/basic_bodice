# Epics and stories v1.1

FR coverage: FR1 2.1 · FR2 2.2 · FR3 2.3 · FR4 2.4 · FR5 2.5 · FR6 1.2 · FR7 3.1–3.3 · FR8 1.1 · NFR2 1.1 · NFR3 1.3 · NFR4/6 1.4

## Epic 1: Production readiness
### 1.1 Resilient, versioned storage
As a user, I want my data kept safely, so a storage problem never loses or breaks it.
- Given storage is blocked, when the app starts, then it works with defaults.
- Given v1 data, when v1.1 starts, then it becomes one profile with the same values and checkmarks.
- Given a corrupt field, when loading, then only that field falls back.
- Given 355 typed for Bust, then it is rejected with a 1–120 in message.
- Paper, Labels, Grid and Guides persist.
### 1.2 Version, update notice and error reporting
- About shows the version; `sw.js` cache and `package.json` use the same version.
- Given a new worker takes over an open page, then a toast offers Reload.
- Given an uncaught error, then a toast says so and data stays saved.
### 1.3 Security hardening
- CSP present and no violations in any flow; shared names render as text.
### 1.4 Quality gates
- `npm run lint`, `npm test`, `npm run e2e` pass; axe finds no violations; CI runs them and deploys only after.

## Epic 2: Nice-to-have features
### 2.1 Measurement profiles
- Create from Size 8, duplicate, rename inline, switch, delete with Undo; each keeps rounding, dart option and checkmarks; the last profile cannot be deleted.
### 2.2 Share by link
- Share uses the share sheet or copies the link; opening it shows a preview; Add creates a profile; invalid links show a message; the query is removed from the URL.
### 2.3 Centimetre and inch-mark input
- "90 cm" = 90/2.54 in; "900 mm" the same; "35.5 in" and `35 4/8"` accepted.
### 2.4 Outline view
- Guides off hides dashed guides and their labels on screen, in PNG/SVG/PDF and in the page count.
### 2.5 Install help
- iPhone Safari (not installed, not framed) shows a dismissible hint; Chromium install prompt shows an Install button.

## Epic 3: Branding
### 3.1 Brand assets
- Vector logo; icons, favicon, iPhone splash screens and social image generated from it by a script.
### 3.2 Brand in the app
- Brand header with About sheet: version, privacy note, credits, links.
### 3.3 Branded exports
- Logo and name on PDF pages and SVG/PNG title band; drafting content unchanged.
