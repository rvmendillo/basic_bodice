// Lighthouse on the built site (story 10.1): every category, mobile and desktop, served from _site on localhost (a
// secure context, as the live https site is) under the live path /basic_bodice/. Prints each audit that is not full
// marks and exits 1 when a category is below LH_MIN (100), or Performance below LH_PERF_MIN (95). Usage: node scripts/lighthouse.mjs [url]
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname, normalize } from 'node:path';
import { gzipSync } from 'node:zlib';
import lighthouse from 'lighthouse';
import * as chromeLauncher from 'chrome-launcher';

const ROOT = join(import.meta.dirname, '..', '_site');
const MIN = Number(process.env.LH_MIN ?? 100), PERF_MIN = Number(process.env.LH_PERF_MIN ?? 95); // Performance floor: simulated mobile timings vary by machine
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.wasm': 'application/wasm',
  '.txt': 'text/plain', '.xml': 'application/xml', '.woff2': 'font/woff2', '.map': 'application/json', '.ico': 'image/x-icon' };

function serve() {
  return new Promise((resolve) => {
    const server = http.createServer(async (req, res) => {
      const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (!path.startsWith('/basic_bodice/')) { res.writeHead(404).end(); return; }
      let file = normalize(join(ROOT, path.slice('/basic_bodice/'.length)));
      if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
      try { if ((await stat(file)).isDirectory()) file = join(file, 'index.html'); const body = await readFile(file), type = TYPES[extname(file)] ?? 'application/octet-stream';
        // gzip as GitHub Pages serves text, so the timings match the live site
        if (/gzip/.test(req.headers['accept-encoding'] ?? '') && /text|json|javascript|svg|xml|wasm/.test(type)) res.writeHead(200, { 'content-type': type, 'content-encoding': 'gzip', vary: 'accept-encoding' }).end(gzipSync(body));
        else res.writeHead(200, { 'content-type': type }).end(body); }
      catch { res.writeHead(404).end(); }
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

const server = process.argv[2] ? null : await serve();
const url = process.argv[2] ?? `http://localhost:${server.address().port}/basic_bodice/`;
const chrome = await chromeLauncher.launch({ chromePath: process.env.CHROME_PATH ?? '/opt/pw-browsers/chromium/chrome-linux/chrome', chromeFlags: ['--headless=new', '--no-sandbox'] });
let ok = true;
for (const preset of ['mobile', 'desktop']) {
  const config = preset === 'desktop' ? (await import('lighthouse/core/config/desktop-config.js')).default : undefined;
  const { lhr } = await lighthouse(url, { port: chrome.port, output: 'json', logLevel: 'error' }, config);
  for (const cat of Object.values(lhr.categories)) {
    const score = Math.round(cat.score * 100);
    console.log(`${preset} ${cat.title}: ${score}`);
    if (score < (cat.id === 'performance' ? PERF_MIN : MIN)) ok = false;
    for (const ref of cat.auditRefs) {
      const a = lhr.audits[ref.id];
      if (ref.weight > 0 && a.score !== null && a.score < 1) console.log(`  ✗ ${a.id}: ${a.title}${a.displayValue ? ` (${a.displayValue})` : ''}`);
    }
  }
}
await chrome.kill();
server?.close();
process.exit(ok ? 0 : 1);
