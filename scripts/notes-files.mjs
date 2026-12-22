// The sealed notes folder (vault v4, js/vault.js): the users file and the parts, opened and written for the scripts.
// A version 3 folder (one notes.enc.json) opens as parts too; it must be split (scripts/notes-split.mjs) before writing.
import { readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { openVault, openPart, sealPart, changeVault, partOf, USERS_FILE, PART_FILES } from '../js/vault.js';

/** The notes in `dir` opened with `passphrase`: { dir, v, users, key, parts: { notes, voice, comic: items } }. */
export async function openNotesDir(dir, passphrase) {
  const usersPath = join(dir, USERS_FILE);
  if (existsSync(usersPath)) {
    const users = readFileSync(usersPath, 'utf8');
    const { key, parts: list } = await openVault(users, { passphrase });
    const parts = { notes: [], voice: [], comic: [] };
    for (const [name, { file }] of Object.entries(list)) parts[name] = await openPart(readFileSync(join(dir, file), 'utf8'), key, name);
    return { dir, v: 4, users, key, parts };
  }
  const text = readFileSync(join(dir, PART_FILES.notes), 'utf8');
  const { items, key } = await openVault(text, { passphrase });
  const parts = { notes: [], voice: [], comic: [] };
  for (const it of items) parts[partOf(it)].push(it);
  return { dir, v: 3, text, key, parts };
}

const atomic = (path, text) => { writeFileSync(`${path}.tmp`, text); renameSync(`${path}.tmp`, path); };
/** Seal the parts named in `names` again and write them with the users file. Returns { users, sizes: { file: bytes } }. */
export async function saveParts(nd, names) {
  if (nd.v !== 4) throw new Error(`${nd.dir} is still one version 3 file: split it first (scripts/notes-split.mjs).`);
  let users = nd.users;
  const sizes = {};
  for (const name of names) {
    const file = PART_FILES[name] ?? `${name}.enc.json`, text = await sealPart(name, nd.parts[name], nd.key);
    atomic(join(nd.dir, file), text);
    sizes[file] = text.length;
    users = await changeVault(users, nd.key, { part: { name, file, size: text.length } });
  }
  atomic(join(nd.dir, USERS_FILE), users);
  nd.users = users;
  return { users, sizes };
}
export const writeUsers = (dir, users) => atomic(join(dir, USERS_FILE), users);
export { atomic };
