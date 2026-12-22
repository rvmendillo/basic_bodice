# Story 9.5: App shell back under its download budget

Status: done

## Story
As a user, I want the app to install and start fast, so the code needed only for some features loads when I first use them.

## Acceptance Criteria
1. The app shell precached at install is ≤ 320 KB gzipped again (tests/perf/budgets.test.mjs), without raising the budget.
2. Code used only by some features loads on first use with dynamic `import()` and is cached by the service worker (still works offline after "Download everything for offline" and after first use): at least the comic (js/comic.js, js/comic-art.js), the style families beyond the picker's metadata (js/styles/skirts*.js, bodice.js, blazer.js, sleeves.js, collars.js, drapestyle.js), and other feature-only modules found by measuring.
3. The notes-file budget in the same test reflects the user's decision (Opus voices, ~32 MB): set to 34 MB.
4. No feature regresses: `npm run check` 100%, `npm run e2e:pages`, `npm run perf`; offline e2e still passes (lazily loaded modules in the offline download list).
