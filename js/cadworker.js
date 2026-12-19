// The Full CAD check runs here, off the page: the engines (OpenCascade, Pyodide with ezdxf) load on the first request
// and stay loaded for the next. Message in: { pieces, dxf }. Out: { stage } while working, then { occt, dxf } or { error }.
import { loadOcct, loadEzdxf, occtCheck, dxfAudit } from './cad.js';

const vendor = new URL('../vendor/', import.meta.url);
const base = vendor.protocol === 'file:' ? vendor.pathname : vendor.href; // Node (tests) wants a path, the browser a URL
const read = async (p) => new Uint8Array(await (await fetch(new URL(`pyodide/${p}`, vendor))).arrayBuffer());
let oc = null, py = null;
self.onmessage = async ({ data }) => {
  try {
    self.postMessage({ stage: 'OpenCascade' });
    oc ??= await loadOcct(`${base}opencascade/`);
    const occt = occtCheck(oc, data.pieces);
    self.postMessage({ stage: 'ezdxf' });
    py ??= await loadEzdxf(`${base}pyodide/`, read);
    self.postMessage({ occt, dxf: dxfAudit(py, data.dxf) });
  } catch (e) {
    self.postMessage({ error: String(e?.message ?? e) });
  }
};
