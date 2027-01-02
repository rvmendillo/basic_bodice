// Exact money for the Studio (story 11.0, constitution VII): rationals over BigInt, never binary floats. Values stay
// exact through every step (₱250 ÷ 36 × 45 is exactly ₱312.50) and are rounded half up to the centavo only when shown.

const gcd = (a, b) => { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) [a, b] = [b, a % b]; return a; };
function make(n, d) {
  if (d === 0n) throw new RangeError('Division by zero.');
  if (d < 0n) { n = -n; d = -d; }
  const g = gcd(n, d) || 1n;
  return Object.freeze({ n: n / g, d: d / g });
}
/** A rational from a bigint, a safe integer, a decimal string ("0.15", "-2.5", "1,250.50") or a rational. */
export function R(x) {
  if (x && typeof x === 'object' && typeof x.n === 'bigint') return x;
  if (typeof x === 'bigint') return make(x, 1n);
  if (typeof x === 'number') {
    if (!Number.isSafeInteger(x)) throw new TypeError('Use a decimal string for a non-integer number.'); // no float money
    return make(BigInt(x), 1n);
  }
  const s = String(x).trim().replace(/,/g, ''), m = /^([+-]?)(\d*)(?:\.(\d*))?$/.exec(s);
  if (!m || (m[2] === '' && (m[3] ?? '') === '')) throw new TypeError(`Not a number: ${x}`);
  const frac = m[3] ?? '', n = BigInt(`${m[2] || '0'}${frac}`) * (m[1] === '-' ? -1n : 1n);
  return make(n, 10n ** BigInt(frac.length));
}
export const ZERO = R(0), ONE = R(1);
export const add = (a, b) => { a = R(a); b = R(b); return make(a.n * b.d + b.n * a.d, a.d * b.d); };
export const sub = (a, b) => { b = R(b); return add(a, make(-b.n, b.d)); };
export const mul = (a, b) => { a = R(a); b = R(b); return make(a.n * b.n, a.d * b.d); };
export const div = (a, b) => { a = R(a); b = R(b); return make(a.n * b.d, a.d * b.n); };
export const cmp = (a, b) => { a = R(a); b = R(b); const x = a.n * b.d - b.n * a.d; return x > 0n ? 1 : x < 0n ? -1 : 0; };
export const sum = (list) => list.reduce((s, x) => add(s, x), ZERO);
export const isNeg = (a) => R(a).n < 0n;
const PARTS = { '½': '1/2', '¼': '1/4', '¾': '3/4', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8' };
/**
 * A typed amount as an exact value: "1,250.50", "35 4/8", "3/4", "2½". Refused, in words, when it is not a number or is
 * negative. A comma only parts thousands: "12,5" is refused, as it could be meant as 12.5.
 */
export function amount(s, what = 'An amount') {
  const t = String(s || '0').replace(/[½¼¾⅛⅜⅝⅞]/g, (c) => ` ${PARTS[c]}`).trim(), part = /^(?:(\d+)\s+)?(\d+)\/(\d+)$/.exec(t);
  let r;
  try {
    if (t.includes(',') && !/^-?\d{1,3}(,\d{3})+(\.\d*)?$/.test(t)) throw new TypeError('a comma elsewhere');
    r = part ? add(part[1] ?? 0, div(part[2], part[3])) : R(t);
  } catch { throw new Error(`${what}: type a number.`); }
  if (cmp(r, ZERO) < 0) throw new Error(`${what} cannot be negative.`);
  return r;
}
/** A percentage as a rational: pct('15') = 3/20. */
export const pct = (p) => div(p, 100);

/** Centavos, rounded half up (away from zero for negatives), as a bigint. */
export function centavos(a) {
  a = R(a);
  const neg = a.n < 0n, n = (neg ? -a.n : a.n) * 100n, q = n / a.d, r = n % a.d;
  const c = r * 2n >= a.d ? q + 1n : q;
  return neg ? -c : c;
}
/** Rounded to the centavo, as a rational (for amounts that are kept, e.g. a payment). */
export const round = (a) => make(centavos(a), 100n);
/** "₱19,001.25": PHP, two decimals, half up. */
export function php(a) {
  const c = centavos(a), neg = c < 0n, abs = neg ? -c : c, whole = (abs / 100n).toString(), cents = (abs % 100n).toString().padStart(2, '0');
  return `${neg ? '−' : ''}₱${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${cents}`;
}
/** A plain decimal with `places` digits (half up), for quantities and percentages. */
export function fixed(a, places = 2) {
  a = R(a);
  const k = 10n ** BigInt(places), neg = a.n < 0n, n = (neg ? -a.n : a.n) * k, q = n / a.d, r = n % a.d, v = r * 2n >= a.d ? q + 1n : q;
  const s = v.toString().padStart(places + 1, '0');
  return `${neg && v ? '-' : ''}${places ? `${s.slice(0, -places)}.${s.slice(-places)}` : s}`;
}
/** The same without zeros at its end: "12.5", "3". */
export const short = (a, places = 2) => { const s = fixed(a, places); return s.includes('.') ? s.replace(/\.?0+$/, '') : s; };
/** A rational as a JSON-safe string "n/d", and back (records keep exact values). */
export const toJSON = (a) => { a = R(a); return a.d === 1n ? `${a.n}` : `${a.n}/${a.d}`; };
export function fromJSON(s) {
  const [n, d = '1'] = String(s).split('/');
  if (!/^-?\d+$/.test(n) || !/^\d+$/.test(d)) throw new TypeError(`Not an exact value: ${s}`);
  return make(BigInt(n), BigInt(d));
}
