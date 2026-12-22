// scripts/deploy-pages.sh (1.39.2, story 10.9): the users file can be published from the app, so a deploy never puts back
// an older one: it stops when the local notes/users.enc.json differs from the source branch on origin.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, copyFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...args], { cwd, stdio: 'pipe' }).toString();

function repo() {
  const root = mkdtempSync(join(tmpdir(), 'bodice-deploy-')), origin = join(root, 'origin.git'), work = join(root, 'work');
  git(root, 'init', '-q', '--bare', origin);
  git(root, 'clone', '-q', origin, work);
  git(work, 'checkout', '-q', '-b', 'main');
  mkdirSync(join(work, 'scripts')); mkdirSync(join(work, 'notes'));
  copyFileSync('scripts/deploy-pages.sh', join(work, 'scripts/deploy-pages.sh'));
  // A stand-in build: leaves a mark, and a site to publish.
  writeFileSync(join(work, 'scripts/build-pages.mjs'), "import { mkdirSync, writeFileSync } from 'node:fs'; mkdirSync('_site', { recursive: true }); writeFileSync('_site/index.html', 'site'); writeFileSync('built', '1');\n");
  writeFileSync(join(work, 'notes/users.enc.json'), '{"v":4,"from":"app"}');
  writeFileSync(join(work, '.gitignore'), '_site/\nbuilt\n');
  git(work, 'add', '-A'); git(work, 'commit', '-qm', 'start'); git(work, 'push', '-q', '-u', 'origin', 'main');
  return work;
}
const deploy = (work) => spawnSync('bash', ['scripts/deploy-pages.sh'], { cwd: work, encoding: 'utf8' });

test('deploy: stops when the users file differs from origin\'s (published from the app, or not pushed)', () => {
  const work = repo();
  writeFileSync(join(work, 'notes/users.enc.json'), '{"v":4,"from":"older copy"}');
  const r = deploy(work);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /notes\/users\.enc\.json differs from origin\/main/);
  assert.equal(existsSync(join(work, 'built')), false, 'nothing built or pushed');
});

test('deploy: stops when origin cannot be checked (a branch never pushed): it fails closed', () => {
  const work = repo();
  git(work, 'checkout', '-q', '-b', 'never-pushed');
  const r = deploy(work);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Could not fetch origin\/never-pushed/);
  assert.equal(existsSync(join(work, 'built')), false);
});

test('deploy: goes ahead when the users file is the one on origin', () => {
  const work = repo();
  const r = deploy(work);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(existsSync(join(work, 'built')), true);
  assert.match(git(work, 'ls-remote', 'origin', 'gh-pages'), /refs\/heads\/gh-pages/);
});
