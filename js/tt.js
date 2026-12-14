// Trusted Types (OWASP client-side: DOM XSS). The page's CSP says `require-trusted-types-for 'script'`, so in browsers
// that enforce it (Chromium) a plain string can no longer reach innerHTML or a script URL. This default policy is the
// one door: HTML strings pass, because every place that builds HTML escapes what it puts in (esc() in app.js and
// draw.js; typed notes and decrypted text use textContent); script URLs must be this site's own; script text never.
export function installPolicy(tt = globalThis.trustedTypes, origin = globalThis.location?.origin) {
  if (!tt?.createPolicy || tt.defaultPolicy) return null;
  return tt.createPolicy('default', {
    createHTML: (s) => s,
    createScriptURL: (u) => {
      const url = new URL(u, globalThis.location?.href ?? origin);
      if (url.origin !== origin) throw new TypeError(`Blocked script from ${url.origin}`);
      return url.href;
    },
    createScript: () => { throw new TypeError('Blocked inline script'); },
  });
}
installPolicy();
