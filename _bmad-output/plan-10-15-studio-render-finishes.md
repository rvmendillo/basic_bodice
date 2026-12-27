---
title: 'The Studio render finishes, says what is happening, and needs no secret to copy'
type: bugfix
ticket: '10-15-studio-render-finishes'
created: '2026-12-27'
status: built
baseline_revision: 'bb8236a16c74dd1bdd4dc2504907aee57a968f19'
route: 'oneshot'
route_source: 'pinned'
risk: 'medium'
review: 'none'
review_source: 'pinned'
lenses_ran: []
review_loop_iteration: 0
context: ['docs/stories/10-15-studio-render-finishes.md', 'openspec/changes/add-studio-render/specs/studio-render/spec.md', '.specify/memory/constitution.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The first real Studio render was cut off after 60 minutes: it needed about two hours. The app then said "Finishing" without end, and each tap on "Set up the studio…" replaced the key without asking. The Studio's backup file also derives its key with PBKDF2, where constitution V asks for Argon2id.

**Approach:** Give the render a time limit it cannot pass (stills first), let the job always answer in words, and let the app name a stopped job and send the same sealed photos again. Let the app save the secret in GitHub by itself, ask before replacing a key, and show the key's state. New backup files use Argon2id; older ones still open.

</frozen-after-approval>

## Implementation Notes

- One-shot: the owner approved the whole of section A of the plan; the causes were read from the job's own log and measured.
- Measured here on 4 cores (test face): a still at 1080×1350 and 128 samples takes 91 to 103 s; a frame at 720×900 takes 8.9 s at 16 samples, 10.7 s at 24, 15.4 s at 32. The old settings needed 75 pictures of the first kind.
- A push to the `studio` branch runs that branch's own copy of the workflow, so the fix is in the scripts, which the job takes from the default branch.

## Verification

**Commands:**
- `node --test tests/studio.test.mjs tests/studio-job.test.mjs tests/studio-backup.test.mjs` -- expected: all pass
- `E2E_PART=restore node tests/e2e/run.mjs` -- expected: all pass
- `openspec validate add-studio-render --strict` -- expected: valid

**Manual checks (if no CLI):**
- One full-size render of the avatar's test face with `render.py`, timed: under 18 minutes, three stills and a turn; look at the pictures.
