// Code server for the class notes (Cloudflare Worker). It keeps, per entry, an authenticator secret and a random 32-byte
// share in KV. POST /share gives the share only for a live 6-digit code (each code once, 5 wrong codes per 15 minutes).
// POST /enroll makes an entry, and needs the setup token (secret ENROLL_TOKEN). The share never leaves except for a
// valid code, and the notes file never holds it, so the code is a real second factor. See worker/README.md.
import { newTotpSecret, matchStep, otpauthURI } from '../js/totp.js';

export const ORIGINS = ['https://rvmendillo.github.io'];
const LIMIT = 5, WINDOW = 15 * 60 * 1000;
const b64 = (bytes) => btoa(String.fromCharCode(...bytes));

function cors(req) {
  const origin = req.headers.get('origin');
  return ORIGINS.includes(origin)
    ? { 'access-control-allow-origin': origin, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type', vary: 'origin' } : {};
}
const reply = (req, status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...cors(req) } });

/** Compare two strings in time that does not depend on where they differ. */
async function same(a, b) {
  const h = async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(s))));
  const [x, y] = await Promise.all([h(a), h(b)]);
  return x.reduce((d, v, i) => d | (v ^ y[i]), 0) === 0;
}

export default {
  async fetch(req, env, ctx, now = Date.now()) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
    const path = new URL(req.url).pathname.replace(/\/+$/, '');
    if (req.method !== 'POST' || !['/enroll', '/share'].includes(path)) return reply(req, 404, { error: 'not found' });
    let body;
    try { body = await req.json(); } catch { return reply(req, 400, { error: 'bad request' }); }

    if (path === '/enroll') {
      if (!env.ENROLL_TOKEN || !(await same(body.token, env.ENROLL_TOKEN))) return reply(req, 403, { error: 'wrong token' });
      const id = crypto.randomUUID(), secret = newTotpSecret();
      const entry = { secret, share: b64(crypto.getRandomValues(new Uint8Array(32))), last: -1, fails: 0, since: now };
      await env.NOTES2FA.put(`e:${id}`, JSON.stringify(entry));
      const label = String(body.label ?? 'Class notes').slice(0, 40);
      return reply(req, 200, { id, otpauth: otpauthURI(label, secret), secret });
    }

    const key = `e:${String(body.id ?? '')}`;
    const entry = JSON.parse((await env.NOTES2FA.get(key)) ?? 'null');
    if (!entry) return reply(req, 404, { error: 'unknown entry' });
    if (now - entry.since > WINDOW) { entry.fails = 0; entry.since = now; }
    if (entry.fails >= LIMIT) return reply(req, 429, { error: 'too many tries' });
    if (!/^\d{6}$/.test(String(body.code ?? ''))) return reply(req, 400, { error: 'bad code' });
    const step = await matchStep(entry.secret, body.code, now);
    if (step < 0) {
      entry.fails += 1;
      await env.NOTES2FA.put(key, JSON.stringify(entry));
      return reply(req, 401, { error: 'wrong code' });
    }
    if (step <= entry.last) return reply(req, 409, { error: 'code already used' });
    entry.last = step; entry.fails = 0;
    await env.NOTES2FA.put(key, JSON.stringify(entry));
    return reply(req, 200, { share: entry.share });
  },
};
