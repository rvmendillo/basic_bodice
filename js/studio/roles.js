// Studio roles and keys (story 11.0 §4F, spec studio-roles, constitution VII). Each app user has a role; the role
// decides which views and actions are offered. Costs, rates, prices, payments and accounts are sealed with the finance
// key, which is wrapped only for the devices of roles that may see money, so hiding them is not left to the screen.
// Each device has its own X25519 key pair (the private half kept on the device, never extractable); the owner wraps
// the scope keys to each approved device's public key with the same seal the Studio render uses (js/studio.js).
import { newKeyPair, seal, open, url64, from64 } from '../studio.js';

/** The roles, what each may open, and whether it holds the finance key. */
export const ROLES = Object.freeze({
  owner: Object.freeze({ name: 'Owner / admin', finance: true, tabs: Object.freeze(['today', 'clients', 'costing', 'orders', 'money']), manage: true }),
  accounting: Object.freeze({ name: 'Accounting staff', finance: true, tabs: Object.freeze(['today', 'costing', 'orders', 'money']), manage: false }),
  designer: Object.freeze({ name: 'Designer', finance: false, tabs: Object.freeze(['today', 'clients', 'orders']), manage: false }),
  patternmaker: Object.freeze({ name: 'Pattern maker', finance: false, tabs: Object.freeze(['today', 'clients', 'orders']), manage: false }),
  seamstress: Object.freeze({ name: 'Seamstress', finance: false, tabs: Object.freeze(['today', 'orders']), manage: false }),
  assistant: Object.freeze({ name: 'Production assistant', finance: false, tabs: Object.freeze(['today', 'orders']), manage: false }),
});
export const roleOf = (id) => { const r = ROLES[id]; if (!r) throw new RangeError(`Not a role: ${id}`); return r; };
export const can = (role, tab) => roleOf(role).tabs.includes(tab);

/** Users' roles: { userId: role }. The first owner stays: the last owner/admin cannot be demoted. */
export function setRole(roles, user, role, by) {
  roleOf(role);
  if (roles[by] !== 'owner') throw new Error('Only an owner/admin can change roles.');
  const owners = Object.entries(roles).filter(([, r]) => r === 'owner').map(([u]) => u);
  if (roles[user] === 'owner' && role !== 'owner' && owners.length === 1) throw new Error('This is the only owner/admin: make someone else owner first.');
  return Object.freeze({ ...roles, [user]: role });
}

const rawKey = async (k) => new Uint8Array(await crypto.subtle.exportKey('raw', k));
const importKey = (raw) => crypto.subtle.importKey('raw', raw, { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
/** This device's Studio key pair: { privateKey (not extractable), publicRaw } (kept in IndexedDB by the caller). */
export const deviceKeys = () => newKeyPair();

/**
 * The keys file (studio/keys.json on the sync branch): each device's public key, user and role, and the scope keys
 * wrapped for it. `keys`: { studio, finance } CryptoKeys (the owner's). Finance only for finance roles.
 */
export async function wrapFor(file, keys, { device, publicRaw, user, role }) {
  const r = roleOf(role), out = { v: 1, devices: { ...(file?.devices ?? {}) }, studio: { ...(file?.studio ?? {}) }, finance: { ...(file?.finance ?? {}) } };
  out.devices[device] = { pub: url64(publicRaw), user, role };
  out.studio[device] = await seal(publicRaw, await rawKey(keys.studio), `key:studio:${device}`);
  if (r.finance) out.finance[device] = await seal(publicRaw, await rawKey(keys.finance), `key:finance:${device}`);
  else delete out.finance[device];
  return out;
}
/** Take a device out: its wrapped keys go (re-key the finance scope after, for data from then on). */
export function removeDevice(file, device) {
  const out = { ...file, devices: { ...file.devices }, studio: { ...file.studio }, finance: { ...file.finance } };
  delete out.devices[device]; delete out.studio[device]; delete out.finance[device];
  return out;
}
/** This device's scope keys from the keys file: { studio, finance? } (finance absent for a role without it). */
export async function unwrapMine(file, device, { privateKey, publicRaw }) {
  if (!file?.studio?.[device]) return null; // not approved for the Studio yet
  const keys = { studio: await importKey(await open(file.studio[device], privateKey, publicRaw, `key:studio:${device}`)) };
  if (file.finance?.[device]) keys.finance = await importKey(await open(file.finance[device], privateKey, publicRaw, `key:finance:${device}`));
  return keys;
}
export const publicOf = (file, device) => (file?.devices?.[device] ? from64(file.devices[device].pub) : null);
