---
title: 'Publish from the app with the publisher''s own GitHub token'
type: feature
ticket: '10-9-publish-from-app'
created: '2026-12-22'
status: built
baseline_revision: '0eb9b58312fbbeeca97d198f3a2d50581b739eb0'
route: full
route_source: auto
risk: high
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
context: ['docs/stories/10-9-publish-from-app.md', 'openspec/changes/publish-from-app/proposal.md', '.specify/memory/constitution.md', 'docs/security.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Traces:** Story 10.9 AC1–AC6; OpenSpec publish-from-app (class-notes-vault: Changes are published as a file; A publisher's own token, kept safe; No lost update).

**Problem:** Each approval waits until the users file is downloaded, sent to Claude and deployed. The user asked "is it possible to add a github token so the users can auto push" and answered "Token for this repo".

**Approach:** Each publisher keeps their own fine-grained token, encrypted on the device for their person only. With it kept, each change to the users file publishes itself through the GitHub REST API: the source branch and gh-pages, only if both still hold the file the notes were opened from. On failure the change waits, with Publish now and the download. Success signal: an approval made on a phone is live without Claude.

## Boundaries & Constraints

**Always:**
- Only ciphertext (the users file) is committed.
- The token is used only with `api.github.com`.
- Fine-grained tokens only (`github_pat_`).
- The token is encrypted under HKDF(device key, the person's K) and opens only while that person is in.
- Saving needs the app lock on.
- A stale base is refused before any write.
- 100% lines and functions.
- Portrait and landscape; axe-clean.

**Never:**
- The token in code, the repository, CI, logs, backups, exports or a message.
- Publishing the notes parts (`notes`, `voice`, `comic`).
- Force-writes (always the `sha`).
- A token for the native app (story 9.x).
- Publishing at notes open without a tap.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| AC1 | Save token | `github_pat_…`, person locked in | kept encrypted per person; field cleared | classic or bad token refused; no lock refused |
| AC2 | Change with token | approve/remove/rename | committed to the default branch and gh-pages; nothing waits | message names the cause; Publish now and download stay |
| AC3 | Stale base | the remote sha differs from blob(base) | nothing written | "changed on GitHub since…: open the notes again" |
| AC3 | GitHub refuses | 401/403/404/409/422/offline | message per cause | change keeps waiting |
| AC1 | Other device or person | a copy of the storage, another K | token does not open | treated as no token |
| AC5 | Deploy behind origin | local users file ≠ origin's | deploy stops | says to pull first |

</frozen-after-approval>

## Code Map

- `js/publish.js` (new; draft in the scratchpad `publish/`) -- repoOf, cleanToken, saveToken/loadToken/hasToken/forgetToken({K,user}), gitBlobSha, publishUsers({base}), githubMessage.
- `js/facestore.js` `aesKey()` -- the pattern for HKDF from `deviceKey()`; reuse it, do not change it.
- `js/app.js` -- reads:
  - L1564 `notesKey/notesText/notesPending`; L1627 the close reset;
  - L1648 `fetchNotes` (returns `raw` before `withRebound`); L2016 notes open (set `notesBase`);
  - L2124 `changeNotes` (auto publish after a change); L2136 `pendingNote`;
  - L2064 `syncFaceId` (L2112 `#vault-pending`);
  - L2691 `curK`, `lockRec`, `isOpenUser`;
  - L3150 person removed (forget their token); `#btn-about` listener, `renderOldPasskeys` (About › Publishing beside it).
- `index.html` -- L6 CSP `connect-src`; og:url meta (add `github-repo`); `#vault-pending` (L562, add `#vault-publish`); About `#old-passkeys` (add the Publishing group before it).
- `js/offline.js` PACKAGES notes, and `tests/offline.test.mjs` -- add `js/publish.js` (lazy, offline with the notes).
- `scripts/deploy-pages.sh` -- fetch origin; stop if `notes/users.enc.json` differs from `origin/<branch>`.
- `tests/publish.test.mjs` (new), and the e2e restore block (`rsctx`, after "about, older passkeys") with a mocked `api.github.com`.

## Tasks & Acceptance

**Execution:**
- [x] `js/publish.js` -- per-person token store, blob sha, base check on both branches then PUT with sha -- AC1–AC4
- [x] `index.html` -- CSP, meta, Publishing group, Publish now -- AC1, AC2
- [x] `js/app.js` -- notesBase; auto publish in changeNotes when a token is kept; Publish now; About › Publishing; forget on person removal -- AC1–AC3
- [x] `js/offline.js`, `tests/offline.test.mjs` -- notes package -- offline
- [x] `scripts/deploy-pages.sh` -- origin guard -- AC5
- [x] `tests/publish.test.mjs`, `tests/e2e/run.mjs` -- matrix rows -- AC6
- [x] docs (user guide, security, decisions, CHANGELOG), 1.39.2 in 4 places + e2e

**Acceptance Criteria:**
- WHEN the person in has no token, the system shall keep the download flow unchanged.
- WHEN About › Publishing shows a kept token, the system shall never show the token itself.

## Implementation Notes

The subagents are unavailable until Dec 25, so the work is implemented directly in this session (the user's standing instruction: build every feature in order, then native iOS). The Quick lens also ran in this session, by inspection against this plan, CLAUDE.md and the diff. The full multi-agent review comes with the max BMAD review at the end of the program.

- Deviation from the Code Map: `js/publish.js` is imported by the shell and precached in `sw.js` (not the notes package), so About › Publishing renders offline and a removed person's token is forgotten without a lazy load. Its cost is about 1.5 KB gzipped, and the shell stays inside its budget.
- Auto publish lives in `changeNotes`. The approval note "Once it is published…" is dropped when the change published itself.
- Also fixed: the living specs' TBD Purpose lines, so `openspec validate --all --strict` passes (24 of 24).

## Design Notes

Encryption key: `HKDF-SHA-256(ikm=K, salt=deviceBits, info="Basic Bodice Block GitHub token v1:"+user)`. The stored form is `{ [user]: { v:1, iv, data } }`.

Base check:

```js
const want = base ? await gitBlobSha(base) : null; // sha1("blob <n>\0" + bytes)
for (const b of branches) if (((await shaOn(b)) ?? null) !== want) throw new Error(STALE);
for (const b of branches) await put(b, { sha: shas[b] });
```

After a publish, `notesBase = notesText` and nothing waits.

## Verification

**Commands:**
- `node --test tests/publish.test.mjs` -- expected: all pass
- `npm run check` -- expected: exit 0, 100% lines and functions
- `npm run e2e:pages`; `node --test tests/perf/budgets.test.mjs tests/docs.test.mjs` -- expected: pass
- `npx -y @fission-ai/openspec@2.4.1 validate publish-from-app --strict` -- expected: valid
