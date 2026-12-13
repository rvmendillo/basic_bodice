// Local persistence that never throws: storage can be missing (private modes, sandboxed frames),
// full, or hold corrupt JSON. Without storage, values live in memory for this visit.
const mem = new Map();
let ls = null;
try {
  ls = globalThis.localStorage;
  ls.setItem('__bodice_probe', '1');
  ls.removeItem('__bodice_probe');
} catch { ls = null; }

export const storageAvailable = () => !!ls;

export function readJSON(key, fallback = null) {
  try {
    const s = ls ? ls.getItem(key) : mem.get(key);
    return s == null ? fallback : JSON.parse(s);
  } catch { return fallback; }
}

/** Returns false when the value could not be stored (it is still kept in memory). */
export function writeJSON(key, value) {
  const s = JSON.stringify(value);
  mem.set(key, s);
  if (!ls) return false;
  try { ls.setItem(key, s); return true; } catch { return false; }
}
