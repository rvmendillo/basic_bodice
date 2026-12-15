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

// Keys kept sealed by the app lock (js/applock.js): read from memory only, and each write goes to `onWrite` (which
// encrypts it) instead of to storage in plain text.
const sealed = new Map();
export function protect(key, onWrite) {
  sealed.set(key, onWrite);
  try { ls?.removeItem(key); } catch { /* storage gone: nothing in plain text to remove */ }
}
export const unprotect = (key) => { sealed.delete(key); };
/** Put a decrypted value in memory (after the app lock opens). */
export const prime = (key, s) => { mem.set(key, s); };
export const removeKey = (key) => { mem.delete(key); try { ls?.removeItem(key); } catch { /* nothing to remove */ } };

export function readJSON(key, fallback = null) {
  try {
    const s = ls && !sealed.has(key) ? ls.getItem(key) : mem.get(key);
    return s == null ? fallback : JSON.parse(s);
  } catch { return fallback; }
}

/** Returns false when the value could not be stored (it is still kept in memory). */
export function writeJSON(key, value) {
  const s = JSON.stringify(value);
  mem.set(key, s);
  if (sealed.has(key)) { sealed.get(key)(s); return true; }
  if (!ls) return false;
  try { ls.setItem(key, s); return true; } catch { return false; }
}
