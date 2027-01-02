// Parts of the app that load when they are first needed: the geometry libraries, the 3D view, the face match, the Studio
// (js/app.js), the drafting code (js/styles/index.js). A load that failed, because there was no connection, is tried again
// the next time.

/**
 * A part loaded once: `const geometry = onDemand((again) => import(`./geometry.js${again}`))`, then `await geometry()`. After
 * a load that failed, `again` gives the file an address of its own: a browser may remember that an address failed until the
 * app is opened again, and not ask for it any more (Chrome 153 does). `files`: what the part itself imports and the phone may
 * not have yet, as addresses. They are fetched first, so that nothing is imported, and remembered as failed, without them.
 */
export function onDemand(load, files = []) {
  let part = null, failed = 0;
  const get = async () => {
    for (const r of await Promise.all(files.map((f) => fetch(f)))) if (!r.ok) throw new Error(`a part of it could not be loaded (${r.status})`);
    return load(failed ? `?again=${failed}` : '');
  };
  return () => (part ??= get().catch((e) => { part = null; failed++; throw e; }));
}
/** Why a part or a worker did not load, or stopped, in words. Each browser has its own for a module it could not fetch. */
export const stopped = (e) => (/import|module|fetch|load failed/i.test(e?.message ?? '') ? 'a part of the app could not be loaded. Connect to the internet, then try again.' : e?.message || 'it stopped (no connection, or not enough memory)');
/** The 3D view (js/view3d.js). three.js is no file of the app itself: the phone has it after the first time, or with About › Downloads. */
export const view3dModule = onDemand((again) => import(`./view3d.js${again}`), [new URL('../vendor/three/three.js', import.meta.url)]);
