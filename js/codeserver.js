// Client for the code server (worker/notes-2fa.js, a Cloudflare Worker): it keeps an authenticator secret and a 32-byte
// share, and gives the share only for a live 6-digit code. The share joins a passkey's secret in js/faceid.js, so an
// entry that uses it needs Face ID (or a security key) and a code from Microsoft or Google Authenticator every time.
import { b64ToBytes } from './vault.js';

const REASONS = {
  400: 'Enter the 6-digit code from the authenticator app.',
  401: 'Wrong authenticator code.',
  403: 'Wrong setup token for the code server.',
  404: 'The code server does not know this entry.',
  409: 'That code was already used: wait for the next one.',
  429: 'Too many wrong codes: wait 15 minutes, then try again.',
};
async function call(url, path, body, signal) {
  let res;
  try {
    res = await fetch(new URL(path, url.endsWith('/') ? url : `${url}/`), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal });
  } catch { throw new Error('Could not reach the code server. Check the connection.'); }
  if (!res.ok) throw new Error(REASONS[res.status] ?? `The code server answered with error ${res.status}.`);
  return res.json();
}
/** New entry on the code server (needs its setup token): { id, otpauth } to add to the authenticator app. */
export const enrollCode = (url, token, label) => call(url, 'enroll', { token, label });
/** The 32-byte share for entry `id`, given for a live `code`. */
export async function codeShare(url, id, code, signal) {
  const { share } = await call(url, 'share', { id, code: String(code).replace(/\s/g, '') }, signal);
  const bytes = b64ToBytes(share);
  if (bytes.length !== 32) throw new Error('The code server sent a damaged answer.');
  return bytes;
}
