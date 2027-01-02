// The organizations on this phone (story 11.9; spec organization). Each has a room of its own: its records, its keys, its sync
// and the roles of the people there, so that nothing of one can get into another. The first room is the one the Studio had
// before there were several, under the names it had. Which one is open is each person's own, the same in the whole app.
import { readJSON, writeJSON } from '../store.js';

export const ROOMS_KEY = 'bodice-studio-rooms'; // { more: [the other rooms], open: { user: room }, shared: [the rooms whose organization gets the Dressmaker's clients] }
const kept = () => ({ more: [], open: {}, shared: [], ...readJSON(ROOMS_KEY) });
/** What `name` (a database, a key, a lock) is called in `room`. */
export const inRoom = (name, room) => (room ? `${name}-${room}` : name);
/** A room for the organization with the ID `id`. */
export const roomFor = (id) => id.toLowerCase();
/** Every room there is; '' is the first. */
export const rooms = () => ['', ...kept().more];
/** The one that is open for `user`. */
export const openRoom = (user) => { const { more, open } = kept(); return more.includes(open[user]) ? open[user] : ''; };
export const chooseRoom = (user, room) => { const k = kept(); writeJSON(ROOMS_KEY, { ...k, open: { ...k.open, [user]: room } }); };
export const addRoom = (room) => { const k = kept(); if (room && !k.more.includes(room)) writeJSON(ROOMS_KEY, { ...k, more: [...k.more, room] }); };
/** Whether the Dressmaker's clients in `room` are shared with an organization; `noteShared` keeps that, for a start without the Studio. */
export const isShared = (room) => kept().shared.includes(room);
export const noteShared = (room, yes) => { const k = kept(); if (k.shared.includes(room) !== yes) writeJSON(ROOMS_KEY, { ...k, shared: yes ? [...k.shared, room] : k.shared.filter((r) => r !== room) }); };
/** A further room goes, with everything in it: `names` are its databases and keys (inRoom). */
export async function dropRoom(room, names, { idb = globalThis.indexedDB, drop = (k) => localStorage.removeItem(k) } = {}) {
  const k = kept();
  writeJSON(ROOMS_KEY, { more: k.more.filter((r) => r !== room), open: Object.fromEntries(Object.entries(k.open).filter(([, r]) => r !== room)), shared: k.shared.filter((r) => r !== room) });
  for (const n of names) { drop(inRoom(n, room)); await new Promise((ok) => { const r = idb.deleteDatabase(inRoom(n, room)); r.onsuccess = r.onerror = r.onblocked = ok; }); }
}
