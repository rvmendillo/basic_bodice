# Project rules

- Implementation: always through BMAD (`bmad-build`). Spec Kit and OpenSpec give the spec and the change; BMAD builds it.
- Code review: BMAD only: `bmad-review` (adversarial) first, then the full `bmad-code-review`. Do not use the Claude `code-review` skill (low or max).
- App supports portrait and landscape (manifest `orientation: any`, landscape splash screens, compact landscape tab bar).
- Change process (`docs/process.md`): a BMAD story, then an OpenSpec change (`openspec-propose`) checked against the Spec Kit constitution (`.specify/memory/constitution.md`), then build, the 100% gate, ship, and `openspec-archive-change`.
