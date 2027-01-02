// Where one is in the Studio (story 11.2; spec studio-screens). Each tab keeps its own pages, one over the other, as an iPhone
// app does: what is opened from anywhere opens over the tab on screen, and Back goes to what it was opened from. Every page has
// an entry in the browser's history, so a swipe from the edge of the screen and Android's Back close the page, not the app. An
// entry holds how deep it is, names of pages and ids of records, nothing else.

const SETTLE = 1500; // ms the browser may take to go back where it was asked to
const plain = (page) => Object.fromEntries(Object.entries(page).filter(([k]) => !['top', 'from', 'back'].includes(k)));

/**
 * The pages of every tab. A page is { page, id, … } with what it was opened from: `back` (its name), `top` (how far it was
 * scrolled) and `from` (the row that was tapped). `hist`: the browser's history; `address()`: the address of the view on
 * screen; `moved(closed)`: the person went back with the browser, and `closed` is the lowest page that closed (null: forward).
 */
export function trail({ hist, address, moved }) {
  const tabs = new Map();
  let tab = '', away = true, first = true;
  let going = null; // the browser was asked to go back, and is not there yet
  const pages = () => tabs.get(tab) ?? [];
  const set = (list) => { tabs.set(tab, list); };
  const entry = (n) => ({ st: n, tab, pages: pages().slice(0, n).map(plain) });
  const here = () => hist.state?.st ?? 0; // how deep the entry is that the browser is at
  const want = () => (away ? 0 : pages().length);
  /** Make the browser's history as deep as the pages that are open. Nothing is written while the browser is on its way: it would land elsewhere. */
  const level = () => {
    if (going) return;
    try {
      hist.scrollRestoration = away ? 'auto' : 'manual'; // what one goes back to is drawn anew, and put where it was (ui.js land)
      let at = here();
      if (want() < at) { going = setTimeout(() => { going = null; if (want() >= here()) level(); }, SETTLE); hist.go(want() - at); return; }
      hist.replaceState(entry(at), '', address());
      while (at < want()) hist.pushState(entry(++at), '', address());
    } catch { /* a sandboxed frame may refuse entries: Back on the page works without them */ }
  };
  return {
    /** The pages open over the tab on screen, the lowest first, and the one that is seen. */
    get pages() { return pages(); },
    get page() { return pages().at(-1) ?? null; },
    /** A tab comes on screen, with the pages it had. After a reload the pages that were open are open again. */
    show(next) {
      const { state } = hist;
      if (first && state?.tab === next && state.pages?.length === state.st) tabs.set(next, state.pages.map((p) => ({ ...p })));
      first = false; away = false; tab = next;
      level();
    },
    /** Another part of the app is on screen: its Back is its own. */
    leave() { if (!away) { away = true; level(); } },
    open(page) { set([...pages(), page]); level(); },
    /** `page` in the place of the one that is seen: Back goes where it went before. */
    swap(page) { const { top, from, back } = pages().at(-1) ?? {}; set([...pages().slice(0, -1), { ...page, top, from, back }]); level(); },
    /** `page` in the place of all that are open, or none. */
    only(page = null) { set(page ? [page] : []); level(); },
    /** Close the page that is seen. Returns it. */
    back() { const closed = pages().at(-1) ?? null; set(pages().slice(0, -1)); level(); return closed; },
    /** Record `was` was put right by a new one: the pages open on it show that one. */
    became(was, id) { for (const [t, list] of tabs) tabs.set(t, list.map((p) => (p.id === was ? { ...p, id } : p))); level(); },
    /** Another person or another role: no tab keeps its pages. */
    forget() { tabs.clear(); level(); },
    /** The browser is at another entry (its popstate): where it was asked to go, or where the person went by a swipe or with Back. */
    turned(state) {
      if (state?.st === undefined) return; // not one of ours: a link inside the app, or one that opened it
      if (going) { clearTimeout(going); going = null; level(); return; }
      const at = state.st, was = pages();
      if (away || at === was.length || (at > was.length && state.tab !== tab)) { level(); return; } // one of ours that has nothing to show here
      set(at > was.length ? [...was, ...state.pages.slice(was.length)] : was.slice(0, at));
      level(); moved(was[at] ?? null);
    },
  };
}
