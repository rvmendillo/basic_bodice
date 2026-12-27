// A registration request as a QR code, and the code read back inside the app (story 10.2 follow-up). The new device shows
// its request short enough to be read off a phone's screen; the approving device reads it with the rear camera
// (getUserMedia), frame by frame, or from a photo: BarcodeDetector where the browser has it, else jsQR (vendor/jsqr,
// Apache-2.0, loaded on first use). Nothing leaves the device.
import { REQUEST_PREFIX, url64, from64 } from './faceid.js';

const SIZES = [['dev', 16], ['x', 32], ['y', 32], ['sx', 32], ['sy', 32], ['ex', 32], ['ey', 32], ['ts', 4], ['exp', 4], ['iv', 12], ['sig', 64]];
const time = (n) => Uint8Array.of(n >>> 24, n >>> 16, n >>> 8, n), hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
/**
 * A request code as digits for a QR code, which packs three digits in ten bits: the same request in two thirds of the
 * size, so the QR has far fewer and larger squares. Null when it is not one this app made (the QR then has it in full).
 */
export function toDigits(code) {
  try {
    const o = JSON.parse(new TextDecoder().decode(from64(code.slice(REQUEST_PREFIX.length)))), id = from64(o.id);
    const parts = { dev: from64(o.dev), x: from64(o.x), y: from64(o.y), sx: from64(o.sk.x), sy: from64(o.sk.y), ts: time(o.ts), exp: time(o.exp), iv: from64(o.iv), sig: from64(o.sig), ...(o.epk ? { ex: from64(o.epk.x), ey: from64(o.epk.y) } : {}) };
    const bytes = [Uint8Array.of(o.epk ? 2 : 1, id.length), id, ...SIZES.filter(([k]) => parts[k]).map(([k]) => parts[k]), from64(o.box)]; // the first byte is never 0
    const digits = BigInt(`0x${bytes.map(hex).join('')}`).toString();
    return fromDigits(digits) === code ? digits : null;
  } catch { return null; }
}
/** The request code that toDigits() made these digits of, letter for letter (so its safety code is the same). */
export function fromDigits(digits) {
  const h = BigInt(digits).toString(16), all = Uint8Array.from((h.length % 2 ? `0${h}` : h).match(/../g), (x) => parseInt(x, 16)), sealed = all[0] === 2;
  let at = 2 + all[1];
  const o = { id: url64(all.slice(2, at)) };
  for (const [k, n] of SIZES) if (sealed || (k !== 'ex' && k !== 'ey')) { o[k] = all.slice(at, at + n); at += n; }
  const n = (b) => new DataView(b.buffer).getUint32(0), u = (k) => url64(o[k]);
  return REQUEST_PREFIX + url64(new TextEncoder().encode(JSON.stringify({ v: 2, id: o.id, dev: u('dev'), x: u('x'), y: u('y'), sk: { x: u('sx'), y: u('sy') }, ts: n(o.ts), exp: n(o.exp),
    ...(sealed ? { epk: { x: u('ex'), y: u('ey') } } : {}), iv: u('iv'), box: url64(all.slice(at)), sig: u('sig') })));
}
/** What the QR code of a request holds: the approve link up to its request, then the request, short when it can be. */
export function qrParts(link) {
  const at = link.indexOf('#approve=') + 9, digits = toDigits(link.slice(at));
  return digits ? [[link.slice(0, at)], [digits, 'Numeric']] : [[link]];
}

/** The text of a QR code in an image's pixels ({ data, width, height }), or null. */
export async function decode(img) {
  if (globalThis.BarcodeDetector) {
    try {
      const found = await new globalThis.BarcodeDetector({ formats: ['qr_code'] }).detect(new ImageData(img.data, img.width, img.height));
      if (found[0]?.rawValue) return found[0].rawValue;
    } catch { /* fall through to jsQR */ }
  }
  const { default: jsQR } = await import('../vendor/jsqr/jsqr.js');
  return jsQR(img.data, img.width, img.height, { inversionAttempts: 'attemptBoth' })?.data ?? null;
}

/** The text of a QR code in a photo, or null: read smaller first, then closer to the photo's own size (a code far away). */
export async function decodePhoto(file) {
  const bm = await createImageBitmap(file), big = Math.max(bm.width, bm.height);
  try {
    for (const max of [1200, 2400, 700]) {
      const k = Math.min(1, max / big), c = new OffscreenCanvas(Math.round(bm.width * k), Math.round(bm.height * k)), g = c.getContext('2d');
      g.drawImage(bm, 0, 0, c.width, c.height);
      const text = await decode(g.getImageData(0, 0, c.width, c.height));
      if (text) return text;
    }
    return null;
  } finally { bm.close?.(); }
}

/**
 * Scan with the camera into `video` until a code is read, `stop()` is called or `timeout` ms pass. Resolves to the text
 * or null; rejects with a plain message when the camera cannot be used.
 */
export function scan(video, { timeout = 60000 } = {}) {
  let stream = null, stopped = false, timer = 0;
  const stop = () => { stopped = true; clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()); video.srcObject = null; };
  const done = (async () => {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false }); // without a size, an iPhone gives 640 x 480: too coarse
    } catch (e) {
      throw new Error(e?.name === 'NotAllowedError' ? 'The camera is not allowed: allow it in Settings, or choose a photo of the QR code.' : 'No camera here: choose a photo of the QR code.', { cause: e });
    }
    video.srcObject = stream; video.setAttribute('playsinline', ''); video.muted = true;
    await video.play().catch(() => {});
    timer = setTimeout(stop, timeout);
    const c = new OffscreenCanvas(1, 1), g = c.getContext('2d', { willReadFrequently: true });
    while (!stopped) {
      if (video.videoWidth) { // the middle square, as the preview shows it
        const w = video.videoWidth, hh = video.videoHeight, side = Math.min(w, hh);
        c.width = c.height = Math.min(side, 1000); g.drawImage(video, (w - side) / 2, (hh - side) / 2, side, side, 0, 0, c.width, c.height);
        const text = await decode(g.getImageData(0, 0, c.width, c.height));
        if (text) { stop(); return text; }
      }
      await new Promise((ok) => setTimeout(ok, 200));
    }
    return null;
  })();
  done.catch(stop);
  return Object.assign(done, { stop });
}

/** The request code in an approve link (…#approve=CODE, or its digits from a QR code), or the text itself when it is a bare request. */
export function requestFrom(text) {
  const s = String(text ?? ''), m = s.match(/#approve=([^\s]+)/);
  if (!m) return s.trim();
  try { return /^\d+$/.test(m[1]) ? fromDigits(m[1]) : decodeURIComponent(m[1]); } catch { return m[1]; } // not a request: the reader says so
}
