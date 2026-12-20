// The public step map (docs/class-notes.md) must stay true to the app: every `bodice:<n>` and `skirt:<n>` code
// names a real step, and every step the app shows is listed there. (The typed-out notes themselves are private,
// inside the encrypted Class notes vault.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compute, DEFAULTS } from '../js/calc.js';
import { computeSkirt } from '../js/skirt.js';

const md = readFileSync(new URL('../docs/class-notes.md', import.meta.url), 'utf8');
const cited = { bodice: new Set(), skirt: new Set() };
for (const [, garment, n] of md.matchAll(/`(bodice|skirt):([A-Za-z0-9]+)`/g)) cited[garment].add(n);

const all = {
  bodice: [1, 2].flatMap((pattern) => compute({ ...DEFAULTS }, { pattern }).steps),
  skirt: [1, 2].flatMap((pattern) => computeSkirt({ ...DEFAULTS }, { pattern }).steps),
};
const steps = { bodice: new Set(all.bodice.map((s) => String(s.n))), skirt: new Set(all.skirt.map((s) => String(s.n))) };

test('class notes name only steps that exist in the app', () => {
  for (const g of ['bodice', 'skirt']) {
    const unknown = [...cited[g]].filter((n) => !steps[g].has(n));
    assert.deepEqual(unknown, [], `${g} codes in docs/class-notes.md that are not app steps`);
  }
});

test('class notes list every step the app shows', () => {
  for (const g of ['bodice', 'skirt']) {
    const missing = [...steps[g]].filter((n) => !cited[g].has(n));
    assert.deepEqual(missing, [], `${g} steps missing from docs/class-notes.md`);
  }
  assert.ok(cited.bodice.size >= 25 && cited.skirt.size >= 16, 'both garments are covered');
});

test('class notes give each step its title exactly as the app shows it', () => {
  const rows = [...md.matchAll(/^\| `(bodice|skirt):([A-Za-z0-9]+)` \| ([^|]+?) \|/gm)];
  assert.ok(rows.length >= 41, `${rows.length} table rows`);
  for (const [, g, n, title] of rows) {
    const titles = new Set(all[g].filter((s) => String(s.n) === n).map((s) => s.title));
    assert.ok(titles.has(title), `${g}:${n} "${title}" (the app: ${[...titles].join(' / ')})`);
  }
});

test('process: the Spec Kit constitution exists; every OpenSpec change has a proposal, tasks and delta specs', async () => {
  const { readFileSync, readdirSync, existsSync } = await import('node:fs');
  const root = new URL('../', import.meta.url);
  const constitution = readFileSync(new URL('.specify/memory/constitution.md', root), 'utf8');
  assert.match(constitution, /class notes stay private/i);
  assert.doesNotMatch(constitution, /\[PRINCIPLE_|\[PROJECT_NAME\]/, 'no template placeholders left');
  const changes = readdirSync(new URL('openspec/changes/', root), { withFileTypes: true }).filter((d) => d.isDirectory() && d.name !== 'archive').map((d) => d.name);
  for (const c of changes) {
    for (const f of ['proposal.md', 'tasks.md']) assert.ok(existsSync(new URL(`openspec/changes/${c}/${f}`, root)), `${c}/${f}`);
    assert.ok(existsSync(new URL(`openspec/changes/${c}/specs/`, root)), `${c}/specs`);
  }
  for (const s of readdirSync(new URL('openspec/specs/', root))) assert.match(readFileSync(new URL(`openspec/specs/${s}/spec.md`, root), 'utf8'), /^## Requirements$/m, s);
});

test('process: each Spec Kit feature has a spec, a plan and tasks, with no template placeholders', async () => {
  const { readdirSync, readFileSync } = await import('node:fs');
  const root = new URL('../', import.meta.url);
  const features = readdirSync(new URL('specs/', root), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
  assert.ok(features.length >= 1);
  for (const f of features) {
    for (const doc of ['spec.md', 'plan.md', 'tasks.md']) {
      const t = readFileSync(new URL(`specs/${f}/${doc}`, root), 'utf8');
      assert.doesNotMatch(t, /\[FEATURE( NAME)?\]|\[REMOVE IF UNUSED\]|\[Brief Title\]|NEEDS CLARIFICATION/, `${f}/${doc}`);
    }
    assert.match(readFileSync(new URL(`specs/${f}/plan.md`, root), 'utf8'), /## Constitution Check[\s\S]*VI/, `${f}: checked against every principle`);
  }
  assert.match(readFileSync(new URL('CLAUDE.md', root), 'utf8'), /BMAD only/);
});

test('process: BMAD, Spec Kit and OpenSpec work side by side without colliding', async () => {
  const { readdirSync, readFileSync, existsSync } = await import('node:fs');
  const root = new URL('../', import.meta.url), at = (p) => new URL(p, root);
  const skills = readdirSync(at('.claude/skills/'));
  assert.equal(new Set(skills).size, skills.length, 'skill names are unique');
  for (const prefix of ['bmad-', 'speckit-', 'openspec-']) assert.ok(skills.some((s) => s.startsWith(prefix)), `${prefix} skills installed`);
  // each keeps to its own folders: BMAD _bmad/, _bmad-output/, docs/stories/; Spec Kit .specify/, specs/; OpenSpec openspec/
  for (const d of ['_bmad', '_bmad-output', 'docs/stories', '.specify', 'specs', 'openspec']) assert.ok(existsSync(at(d)), d);
  assert.match(readFileSync(at('_bmad/config.toml'), 'utf8'), /output_folder = "\{project-root\}\/_bmad-output"/, 'BMAD writes only to _bmad-output');
  assert.ok(!existsSync(at('openspec/specs/specs')) && !existsSync(at('specs/openspec')), 'OpenSpec living specs and Spec Kit features never nest');
  // they link up: every OpenSpec change (open or archived) names its BMAD story or the request; every Spec Kit feature names a story
  const changes = [...readdirSync(at('openspec/changes/')).filter((d) => d !== 'archive'), ...readdirSync(at('openspec/changes/archive/'), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => `archive/${d.name}`)];
  for (const c of changes) assert.match(readFileSync(at(`openspec/changes/${c}/proposal.md`), 'utf8'), /Story|story|request/, `${c} links its story`);
  for (const f of readdirSync(at('specs/'))) assert.match(readFileSync(at(`specs/${f}/spec.md`), 'utf8'), /Story|Stor(y|ies)\*\*/, `${f} names its story`);
});
