// Parts of the app that load when they are first needed: the geometry libraries (js/app.js), the drafting code
// (js/styles/index.js). A load that failed, because there was no connection, is tried again the next time.

/**
 * A part loaded once: `const geometry = onDemand((again) => import(`./geometry.js${again}`))`, then `await geometry()`. After
 * a load that failed, `again` gives the file an address of its own: a browser may remember that an address failed until the
 * app is opened again, and not ask for it any more (Chrome 153 does).
 */
export function onDemand(load) {
  let part = null, failed = 0;
  return () => (part ??= load(failed ? `?again=${failed}` : '').catch((e) => { part = null; failed++; throw e; }));
}
