# Story 6.1: Complete documentation and 100% test coverage

Status: done

## Story
As the owner of the app, I want everything decided in the chat written down, and every line of the app's code tested,
so the notes, the choices and the behaviour stay right as the app changes.

## Acceptance Criteria
1. The bodice notes, skirt notes and waist band are typed out word for word, with the handwritten answers and a cited summary of the book pages.
   - That text is private: it is sealed in the Class notes vault (story 6.2), per the user's answer "if you can process it here private make it private".
   - The public [docs/class-notes.md](../class-notes.md) is a step map: each app step (`bodice:<n>`, `skirt:<n>`), its title and its source.
2. `tests/docs.test.mjs` fails if:
   - the step map names a step the app does not have;
   - an app step is missing from it.
3. Docs exist and match v1.9:
   - [user guide](../user-guide.md) (English), [decision log](../decisions.md), [CHANGELOG](../../CHANGELOG.md);
   - [README](../../README.md), [testing](../testing.md), [deploy](../deploy.md);
   - PRD, architecture, epics.
4. `npm run coverage` reports 100% of lines and functions for every `js/*.js` file and exits non-zero otherwise.
   - It counts unit coverage and browser coverage together.
   - No ignore comments, excluded files or lowered thresholds.
5. `npm run check` and CI run lint and the coverage gate; deploy only after they pass.
6. No photo of the notes or the book, and no typed-out notes text, is committed or published in readable form.

## Plan
[_bmad-output/plan-6-1-docs-coverage.md](../../_bmad-output/plan-6-1-docs-coverage.md)
