// Minimal static server for the browser tests (serves the repository root).
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { extname, join, normalize } from 'node:path';

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.json': 'application/json', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.zip': 'application/zip', '.whl': 'application/zip' };

/**
 * `srv` on a free port of this computer: { url, close(), reach(on) }. reach(false): nobody answers there, as without a
 * connection (Safari's engine cannot be told that it is offline: it then loads nothing at all, not even from the service
 * worker; and an answer cut short stops its workers), until reach(true).
 */
export async function listen(srv) {
  const on = (port) => new Promise((ok) => { srv.listen(port, '127.0.0.1', ok); });
  await on(0);
  const { port } = srv.address();
  return { url: `http://localhost:${port}/`, close: () => srv.close(), reach: (yes) => (yes ? on(port) : new Promise((ok) => { srv.close(ok); srv.closeAllConnections(); })) };
}

/** The repository (or a build) at `root`. `over` (path → text) is served in place of the file there: a made-up users file, never the repository's own. */
export function serve(root, over = {}) {
  return listen(createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
    const file = join(root, path.endsWith('/') ? `${path}index.html` : path);
    try {
      const body = over[path.slice(1)] ?? await readFile(file), type = TYPES[extname(file)] || 'application/octet-stream';
      // Compressed like GitHub Pages does (text, JSON and WebAssembly), so transfer sizes are the real ones.
      const zip = /gzip/.test(req.headers['accept-encoding'] ?? '') && /text|json|javascript|svg|wasm|manifest/.test(type);
      res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache', ...(zip ? { 'Content-Encoding': 'gzip' } : {}) });
      res.end(zip ? gzipSync(body) : body);
    } catch { res.writeHead(404); res.end('not found'); }
  }));
}

/**
 * The address the app itself uses for one of its files: the published build names each by its content (scripts/build-pages.mjs),
 * and a module loaded by another address would be a second copy, with a state of its own. addresses(root)('js/app.js').
 */
export function addresses(root) {
  const hashes = JSON.parse(readFileSync(join(root, 'sw.js'), 'utf8').match(/=(\{"[^{}]+"\})/)?.[1] ?? '{}');
  return (f) => `./${f}${hashes[f] ? `?v=${encodeURIComponent(hashes[f])}` : ''}`;
}
