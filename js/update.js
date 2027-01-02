// The app's own updates. The service worker (sw.js) downloads a new version in the background, whole and checked, and it
// waits; this starts it at a moment that loses nothing: just after opening, on the lock screen, back after a while away, or
// left alone, and never while something is open, half typed or running. With automatic updating off it offers a button.
// Nothing here touches the page: the app gives it the moments and shows its messages (js/app.js).

/** How long, in ms: `fresh` after opening, `away` in the background, `idle` untouched; `check` between two looks for updates. */
export const TIMES = Object.freeze({ fresh: 30e3, away: 60e3, idle: 600e3, check: 300e3 });

/**
 * Whether now is a moment to restart. `busy`: something is open, half typed or running. `locked`: the lock screen is up.
 * `hasLock`: a restart asks this person for Face ID again, so it waits until the app is locked or left alone. `touched`:
 * used since it opened. `openFor`, `awayFor` (0 once used again) and `idleFor` in ms.
 */
export function goodMoment({ busy, locked, hasLock, touched, openFor, awayFor, idleFor }) {
  if (busy) return false;
  if (locked || (!touched && openFor < TIMES.fresh)) return true;
  return (!hasLock && awayFor >= TIMES.away) || idleFor >= TIMES.idle;
}

/** "1.10.0" is newer than "1.9.2": the dotted parts compared as numbers. */
export function isNewer(a, b) {
  const x = a.split('.').map(Number), y = b.split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}

/** The version a service worker holds (it answers a message), or null if it does not say within 3 s. */
export function workerVersion(worker, wait = 3000) {
  return new Promise((ok) => {
    const ch = new MessageChannel(), t = setTimeout(() => { ch.port1.close(); ok(null); }, wait);
    ch.port1.onmessage = (e) => { clearTimeout(t); ch.port1.close(); ok(String(e.data ?? '') || null); };
    worker.postMessage({ type: 'version' }, [ch.port2]);
  });
}

/** `worker` fully in charge, or `most` ms later. Safari loads a page past a worker that is still taking over: with no connection that is an error page. */
const inCharge = (worker, most) => new Promise((ok) => {
  const t = setTimeout(ok, most), look = () => { if (worker.state !== 'activating') { clearTimeout(t); ok(); } };
  worker.addEventListener('statechange', look);
  look();
});

const TRIED = 'bodice-restarted', TOLD = 'bodice-updated'; // in sessionStorage: the version this session restarted for; and until it is said

/**
 * The updates of one open app. `sw`: navigator.serviceWorker; `version`: this app's; `auto()`: whether to start a new
 * version by itself; `state()`: the moment (goodMoment); `session`: sessionStorage; `restart()`: save and reload;
 * `offer(version, go)`: a new version waits and automatic updating is off, or did not work: `go()` starts it; `ready()`:
 * one waits (About shows it). `waits`, in ms: how often to look whether it has taken over (`look`), and how long at most
 * when the app locks (`lock`) or the person asked (`asked`), for it to be fully in charge (`active`), and for the browser
 * to say that it has looked for a new version (`answer`).
 */
export function updates({ sw, version, auto, state, session, restart, offer, ready = () => {}, now = Date.now, waits = { look: 500, lock: 4000, asked: 15000, active: 3000, answer: 20000 } }) {
  let reg = null, next = null, going = null, restarting = false, checkedAt = -Infinity, offered = '';

  /**
   * Start the waiting version: it takes over, then the page restarts into it. It takes over only once the old worker has
   * finished what it is doing (a slow phone still opening the app, a download): a restart before that would open the old
   * version again. So the page waits for it: `most` ms at most, or, by itself (0), for as long as it takes, and then only
   * if nothing was begun meanwhile.
   */
  function start(most = 0) {
    if (restarting || !next || (going && !most)) return;
    const { worker, version: v } = next, took = () => worker.state !== 'installed';
    let looks = most / waits.look, leaving = false;
    going = async () => {
      if (leaving) return;
      leaving = true;
      await inCharge(worker, waits.active);
      if (restarting) return;
      if (!most && !goodMoment(state())) { going = null; return; }
      restarting = true;
      if (took()) { session.setItem(TRIED, v); if (v !== version) session.setItem(TOLD, v); }
      restart();
    };
    if (took()) { going(); return; }
    worker.postMessage({ type: 'take-over' });
    const look = () => { if (restarting || !going) return; if (took() || (most && --looks <= 0)) going(); else setTimeout(look, waits.look); };
    setTimeout(look, waits.look); // it says so with controllerchange; looked at too, in case it does not
  }
  /** The person asked for it. */
  const go = () => start(waits.asked);
  /** Start it by itself if this is the moment, or offer it. True once it is starting. */
  function settle() {
    if (going || restarting) return true;
    if (!next) return false;
    if (auto() && session.getItem(TRIED) !== next.version) { // by itself once a session: a version that does not start is never a loop
      if (goodMoment(state())) start();
      return !!going || restarting;
    }
    if (next.version !== version && offered !== next.version) { offered = next.version; offer(next.version, go); } // the same version published again: nothing to say
    return false;
  }
  async function found(worker) {
    next = { worker, version: (await workerVersion(worker)) ?? version };
    if (!settle()) ready();
  }
  return {
    /** Register the worker and follow it. A browser that has none, or blocks it, runs the app without. */
    async start() {
      let had = !!sw.controller; // the first install also takes control: that is not an update
      sw.addEventListener('controllerchange', () => {
        if (going) going(); else if (had) found(sw.controller); // else: another tab started it, or a version before 1.54 was open
        had = true;
      });
      try { reg = await sw.register('sw.js'); } catch { /* blocked here */ }
      if (!reg) return;
      const watch = (w) => w?.addEventListener('statechange', () => { if (w.state === 'installed' && sw.controller && sw.controller !== w) found(w); }); // the first one ever here is no update, also where it is in charge before it says that it is installed (Safari on a slow phone)
      watch(reg.installing);
      reg.addEventListener('updatefound', () => watch(reg.installing));
      if (reg.waiting) await found(reg.waiting); // downloaded the last time the app was open
    },
    go,
    settle,
    /** The app restarts anyway (it locks itself, or another person signs in): into the new version when one waits. */
    leave() { if (auto() && next) start(waits.lock); else restart(); },
    /** The version waiting to start, or null. */
    get waiting() { return next && next.version !== version ? next.version : null; },
    /** Look for a new version (at most once in a while; `force`: now). */
    async check(force = false) {
      if (!reg || (!force && now() - checkedAt < TIMES.check)) return;
      checkedAt = now();
      await Promise.race([reg.update().catch(() => {}), new Promise((ok) => { setTimeout(ok, waits.answer); })]); // offline, or the site is being published: next time
    },
    /** About › Check for updates: { state: 'none' | 'offline' | 'ready' | 'downloading' | 'latest', version }. `published()`: the site's version. */
    async look(published) {
      if (!reg) return { state: 'none', version };
      let site;
      try { site = await published(); } catch { return { state: 'offline', version }; }
      await this.check(true);
      if (next && next.version !== version) return { state: 'ready', version: next.version };
      return isNewer(site, version) || reg.installing ? { state: 'downloading', version: site } : { state: 'latest', version };
    },
    /** The version this restart brought, once, and only when it is really the one running; else null. */
    updated() {
      const v = session.getItem(TOLD);
      session.removeItem(TOLD);
      return v === version ? v : null;
    },
  };
}
