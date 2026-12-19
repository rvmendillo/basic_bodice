# Project rules

- Code review level: `low` only. Never run the `max` code review (removed).
- App supports portrait and landscape (manifest `orientation: any`, landscape splash screens, compact landscape tab bar).
- Change process (`docs/process.md`): a BMAD story, then an OpenSpec change (`openspec-propose`) checked against the Spec Kit constitution (`.specify/memory/constitution.md`), then build, the 100% gate, ship, and `openspec-archive-change`.
