// This device among an organization's: its id there and its key pair, made once and kept in `box` (link.js kv). A registration
// request carries both, so that one approval is enough (story 11.9; js/faceid.js), before the Studio was ever opened here.
import { newPair, openPair } from '../keybox.js';

/** An id for this device, safe in a file path: the approved device's own (js/devicekey.js), or a new one. */
const nameFor = (appDev) => (appDev ? appDev.replace(/[+/=]/g, (c) => ({ '+': '-', '/': '_', '=': '' })[c]) : crypto.randomUUID().slice(0, 8));
/** { device, pair: { privateKey, publicRaw } }; a pair that cannot be read any more is made anew. `appDev`: the approved device's id, if it has one. */
export async function selfOf(box, appDev = null) {
  let device = await box.get('device'), pair = await openPair(await box.get('pair'));
  if (!device) { device = nameFor(appDev); await box.put('device', device); }
  if (!pair) { const made = await newPair(); await box.put('pair', made); pair = await openPair(made); }
  return { device, pair };
}
