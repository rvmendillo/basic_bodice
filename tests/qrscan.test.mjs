// The in-app QR scanner (approve a registration by its QR code): a QR made here, read back by jsQR; the approve link's
// request taken out of it; a real request short enough for a phone's camera. No images committed: the QR is drawn here.
import test from 'node:test';
import assert from 'node:assert/strict';
import qrcode from '../vendor/qrcode/qrcode.js';
import { decode, requestFrom, toDigits, qrParts } from '../js/qrscan.js';
import { registerDevice, requestSafetyCode, REQUEST_PREFIX } from '../js/faceid.js';
import { sealVault, withApprovers } from '../js/vault.js';
import { useDeviceStore } from '../js/devicekey.js';

function pixels(text, cell = 4) {
  const qr = qrcode(0, 'M'); qr.addData(text); qr.make();
  const n = qr.getModuleCount(), size = (n + 8) * cell, data = new Uint8ClampedArray(size * size * 4).fill(255);
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c))
    for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) { const i = (((r + 4) * cell + y) * size + (c + 4) * cell + x) * 4; data[i] = data[i + 1] = data[i + 2] = 0; }
  return { data, width: size, height: size };
}

test('a QR code is read back; an approve link gives its request', async () => {
  const link = 'https://example.test/app/#approve=eyJ2IjoyLCJpZCI6Im1hZGUtdXAifQ%3D%3D';
  assert.equal(await decode(pixels(link)), link);
  assert.equal(requestFrom(link), 'eyJ2IjoyLCJpZCI6Im1hZGUtdXAifQ==');
  assert.equal(requestFrom('  bare-request  '), 'bare-request');
  assert.equal(requestFrom(null), '');
  assert.equal(await decode({ data: new Uint8ClampedArray(40 * 40 * 4).fill(255), width: 40, height: 40 }), null, 'no code: null');
});
test('BarcodeDetector is used where the browser has it, jsQR when it finds nothing', async () => {
  globalThis.ImageData = class { constructor(d, w, h) { this.data = d; this.width = w; this.height = h; } };
  globalThis.BarcodeDetector = class { async detect() { return [{ rawValue: 'from-detector' }]; } };
  assert.equal(await decode(pixels('x')), 'from-detector');
  globalThis.BarcodeDetector = class { async detect() { throw new Error('unsupported'); } };
  assert.equal(await decode(pixels('fallback')), 'fallback');
  delete globalThis.BarcodeDetector; delete globalThis.ImageData;
});

const PRF = new Uint8Array(32).fill(5), memory = () => { let v; return { get: async () => v, put: async (x) => { v = x; } }; };
/** A real request, as a new device makes it, with a passkey id of `n` bytes (Apple's are 20). */
async function request(n, { name = 'Mia tablet', owner = 'Mia', group = '', text = '' } = {}) {
  const raw = new Uint8Array(n).fill(7);
  Object.defineProperty(globalThis.navigator, 'credentials', { configurable: true, value: { create: async () => ({ rawId: raw.buffer, getClientExtensionResults: () => ({ prf: { enabled: true, results: { first: PRF.buffer } } }) }) } });
  useDeviceStore(memory());
  return registerDevice(name, owner, text, { scope: 'app', group });
}
/** The pixels of a QR code of `parts`, as a camera sees it: `px` pixels to a square, turned by `turn` degrees, a little soft. */
function seen(parts, { px, turn = 0 }) {
  const qr = qrcode(0, 'L'); for (const [t, m] of parts) qr.addData(t, m); qr.make();
  const n = qr.getModuleCount(), size = Math.ceil((n + 24) * px), data = new Uint8ClampedArray(size * size * 4).fill(255), a = turn * Math.PI / 180, c = Math.cos(a), k = Math.sin(a);
  const dark = (x, y) => { const u = (x - size / 2) / px, v = (y - size / 2) / px, i = Math.floor(u * c + v * k + n / 2), j = Math.floor(v * c - u * k + n / 2); return i >= 0 && j >= 0 && i < n && j < n && qr.isDark(j, i); };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let on = 0; for (const [dx, dy] of [[-0.6, -0.6], [0.6, -0.6], [0, 0], [-0.6, 0.6], [0.6, 0.6]]) on += dark(x + 0.5 + dx, y + 0.5 + dy) ? 1 : 0;
    const i = (y * size + x) * 4; data[i] = data[i + 1] = data[i + 2] = 235 - 40 * on; // grey, not black and white
  }
  return { n, data, width: size, height: size };
}

test('a request is short in its QR code, and comes back letter for letter, with the same safety code', async () => {
  const { text, key } = await sealVault([{ name: 'n.md', caption: 'n', type: 'text/markdown', data: btoa('x') }], { passphrase: 'demo-pass-1', argon2: { m: 64, t: 1, p: 1 } });
  const sealedTo = await withApprovers(text, key);
  for (const [n, o] of [[20, {}], [32, { text: sealedTo }], [20, { text: sealedTo, group: 'A'.repeat(28), name: 'The atelier\'s big tablet, made-up', owner: 'Everyone' }]]) {
    const code = await request(n, o), digits = toDigits(code), link = `https://rvmendillo.github.io/basic_bodice/#approve=${code}`;
    assert.match(digits, /^\d+$/);
    const [[url], [d, mode]] = qrParts(link);
    assert.equal(url + d, `https://rvmendillo.github.io/basic_bodice/#approve=${digits}`); assert.equal(mode, 'Numeric');
    assert.equal(requestFrom(url + d), code);
    assert.equal(await requestSafetyCode(requestFrom(url + d)), await requestSafetyCode(code));
    const small = seen(qrParts(link), { px: 3 }), before = qrcode(0, 'M'); before.addData(link); before.make();
    assert.ok(small.n <= 85 && small.n < 0.75 * before.getModuleCount(), `${small.n} squares across, ${before.getModuleCount()} before`);
    for (const view of [{ px: 3 }, { px: 3.4, turn: 4 }, { px: 6, turn: 90 }]) assert.equal(await decode(seen(qrParts(link), view)), url + d, `read at ${view.px} pixels to a square, turned ${view.turn ?? 0} degrees`);
  }
});
test('a request this app did not make keeps its whole code in the QR; digits that are none are left as they are', () => {
  const v1 = REQUEST_PREFIX + Buffer.from(JSON.stringify({ v: 1, id: 'cmVx', name: 'New' })).toString('base64url');
  assert.equal(toDigits(v1), null);
  assert.deepEqual(qrParts(`https://example.test/#approve=${v1}`), [[`https://example.test/#approve=${v1}`]]);
  assert.equal(requestFrom('https://example.test/#approve=123456'), '123456');
  assert.equal(requestFrom('https://example.test/#approve=%E0%A4%A'), '%E0%A4%A');
});
