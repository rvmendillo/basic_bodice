// Studio roles and keys (story 11.0 §4F, spec studio-roles, constitution VII). Each app user has a role; the role
// decides which views and actions are offered. Costs, rates, prices, payments and accounts are sealed with the finance
// key, which is wrapped only for the devices of roles that may see money, so hiding them is not left to the screen.
// Each device has its own X25519 key pair (the private half never leaves it: js/keybox.js); the owner wraps the scope keys
// to each approved device's public key with the same seal the Studio render uses (js/studio.js).
import { seal, open, url64 } from '../studio.js';
import { ownerKeyBytes, ownerKeyOf } from './word.js';

/** The Studio's tabs: an atelier's, and for the owner and accounting those of QuickBooks Online (story 11.7). The first is the same place under two names. */
const WORK = Object.freeze(['today', 'orders']), DESIGN = Object.freeze(['today', 'clients', 'orders']), BOOKS = Object.freeze(['today', 'sales', 'expenses', 'reports', 'atelier']);
/**
 * The roles: the tabs each has; what it `may` open, whichever tab that is on: clients (who they are, what they measure), designs (and
 * measuring), orders, costing (prices, materials, suppliers, quotations), money; whether it holds the finance key; and whether it
 * manages the Studio.
 */
const role = (name, tabs, may, more = {}) => Object.freeze({ name, tabs, may: Object.freeze(may), finance: may.includes('money'), manage: false, ...more });
export const ROLES = Object.freeze({
  owner: role('Owner / admin', BOOKS, ['clients', 'designs', 'orders', 'costing', 'money'], { manage: true }),
  accounting: role('Accounting staff', BOOKS, ['clients', 'orders', 'costing', 'money']),
  designer: role('Designer', DESIGN, ['clients', 'designs', 'orders']),
  patternmaker: role('Pattern maker', DESIGN, ['clients', 'designs', 'orders']),
  seamstress: role('Seamstress', WORK, ['orders']),
  assistant: role('Production assistant', WORK, ['orders']),
});
export const roleOf = (id) => { const r = ROLES[id]; if (!r) throw new RangeError(`Not a role: ${id}`); return r; };
/** Whether a role may open what is under `what` ('clients', 'designs', 'orders', 'costing', 'money'). */
export const can = (id, what) => roleOf(id).may.includes(what);
/** Whether a role has the layout of an accountant's program, with its tabs, tables and words. */
export const keepsBooks = (id) => roleOf(id).tabs === BOOKS;

/** Users' roles: { userId: role }. The first owner stays: the last owner/admin cannot be demoted. */
export function setRole(roles, user, role, by) {
  roleOf(role);
  if (roles[by] !== 'owner') throw new Error('Only an owner/admin can change roles.');
  const owners = Object.entries(roles).filter(([, r]) => r === 'owner').map(([u]) => u);
  if (roles[user] === 'owner' && role !== 'owner' && owners.length === 1) throw new Error('This is the only owner/admin: make someone else owner first.');
  return Object.freeze({ ...roles, [user]: role });
}
/**
 * Roles on a phone whose Studio is its own: the first to open it is its owner. When that person is not on the phone any more
 * (removed, or the same one under a new id: a lock set up later, access restored), it is whoever is alone on it, or the first
 * who has no role yet. `people`: the ids on this phone. `roles` itself when nothing changes.
 */
export function withOwner(roles, user, people = []) {
  const here = new Set([user, ...people]), owned = Object.entries(roles).some(([id, r]) => r === 'owner' && here.has(id));
  return owned || (roles[user] && here.size > 1) ? roles : Object.freeze({ ...roles, [user]: 'owner' });
}

export const rawKey = async (k) => new Uint8Array(await crypto.subtle.exportKey('raw', k));
export const importKey = (raw) => crypto.subtle.importKey('raw', raw, { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);

/**
 * The keys file (keys.json on the sync branch): each device's public key, user and role, and the keys wrapped for it.
 * `keys`: { studio, finance (CryptoKeys in use), owner (word.js) }. Finance only for finance roles, the owner key only for
 * the owner's devices. `appDev`: the approved device it is (the notes' devices page). The rest of the file stays as it is.
 */
export function wrapFor(file, keys, { device, publicRaw, user, role, appDev = null }) {
  const devices = { ...file?.devices, [device]: { pub: url64(publicRaw), user, role, ...(appDev ? { appDev } : {}) } };
  return lockFor({ ...file, v: 1, devices }, keys, device, publicRaw, role);
}
/** The keys `role` holds, sealed to one public key, under `id` (a device, or a backup). */
export async function lockFor(file, keys, id, publicRaw, role) {
  const out = removeKeys(file, id), to = async (scope, bytes) => { out[scope][id] = await seal(publicRaw, bytes, `key:${scope}:${id}`); };
  await to('studio', await rawKey(keys.studio));
  if (roleOf(role).finance) await to('finance', await rawKey(keys.finance));
  if (role === 'owner') await to('owner', await ownerKeyBytes(keys.owner));
  return out;
}
/** The file without the keys sealed for `id`. */
export function removeKeys(file, id) {
  const out = { ...file };
  for (const scope of ['studio', 'finance', 'owner']) { out[scope] = { ...file[scope] }; delete out[scope][id]; }
  return out;
}
/** Take a device out: its wrapped keys go (the Studio then gets new ones: link.js). */
export function removeDevice(file, device) {
  const out = { ...removeKeys(file, device), devices: { ...file.devices } };
  delete out.devices[device];
  return out;
}
/** This device's keys from the keys file: { studio, finance?, owner? } (absent for a role without them). */
export async function unwrapMine(file, device, { privateKey, publicRaw }) {
  if (!file?.studio?.[device]) return null; // not approved for the Studio yet
  const from = (scope) => open(file[scope][device], privateKey, publicRaw, `key:${scope}:${device}`), keys = { studio: await importKey(await from('studio')) };
  if (file.finance?.[device]) keys.finance = await importKey(await from('finance'));
  if (file.owner?.[device]) keys.owner = await ownerKeyOf(await from('owner'));
  return keys;
}
