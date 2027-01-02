// The organization a device belongs to (story 11.9; spec organization): its ID, and the branch of the repository that is its
// own. The Studio that was shared before there were IDs is the first one, and stays on its branch. Knowing an ID gives
// nothing: who may read is in the keys file (link.js), under its owner's signature, and so is the ID.
import { signed } from './word.js';

/** The branch of the first organization; each further one has its own, named by its ID. */
export const FIRST = 'studio-data', OTHERS = 'org-';
const LETTERS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ', LONG = 8; // none that looks like another: no 0 and O, no 1 and I
/** A new ID (40 random bits). */
export const newId = () => [...crypto.getRandomValues(new Uint8Array(LONG))].map((b) => LETTERS[b % LETTERS.length]).join('');
/** An ID as it is read out and written down: "K7QX-3MPA". */
export const spoken = (id) => `${id.slice(0, LONG / 2)}-${id.slice(LONG / 2)}`;
/** What somebody typed, as an ID; null when it is none. */
export function idFrom(text) {
  const t = String(text ?? '').toUpperCase().replace(/[\s-]/g, '');
  return t.length === LONG && [...t].every((c) => LETTERS.includes(c)) ? t : null;
}
export const branchOf = (id) => OTHERS + id.toLowerCase();
/** The ID that a branch is named by; null for the first one's. */
export const idOn = (branch) => idFrom(branch.startsWith(OTHERS) ? branch.slice(OTHERS.length) : '');

/** The list on a branch as its owner signed it, or null: none there, or not as an owner wrote it. `rem`: sync.js remote(); `path`: the keys file. */
async function listOn(rem, path) {
  const got = await rem.getJSON(path);
  try { return got && await signed(got.json); } catch (e) { if (e.spoiled) return null; throw e; }
}
/** The branch of the organization with this ID, or null when there is none. `at(branch)`: the repository's side on it. */
export async function findOrg(at, id, path) {
  const own = branchOf(id);
  if ((await at(FIRST).branches(own)).includes(own)) return own;
  return (await listOn(at(FIRST), path))?.org?.id === id ? FIRST : null;
}
/** A branch for a new organization with the ID `id`: the first one's while nobody has it, else one of its own. */
export const placeFor = async (at, id, path) => ((await at(FIRST).getJSON(path)) ? branchOf(id) : FIRST);
/** Every branch an organization is on. */
export const branchesOf = async (at) => [FIRST, ...(await at(FIRST).branches(OTHERS))];
