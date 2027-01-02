// What a person does in the Studio, for the browser tests: tabs, rows that open pages, Back, Find and Add, forms, and what
// the app says. Everything waits for the screen, never for a time; what does not come says where the person was instead.

/** Before the app starts: every message it shows is kept, so a short one is not missed. */
export const listen = () => {
  window.said = [];
  new MutationObserver(() => { const t = document.querySelector('#toast .toast-msg')?.textContent; if (t && t !== window.said.at(-1)) window.said.push(t); }).observe(document, { subtree: true, childList: true, characterData: true });
};
/**
 * The app closed and opened again on a phone whose Studio knows these roles ({ person: role }; without a lock the person is
 * 'owner') and has this place in a shared Studio: { state: 'in', role, user, gen }, or null for none.
 */
export async function reopened(pg, roles, place) {
  await pg.evaluate(([r, p]) => new Promise((done) => {
    localStorage.setItem('bodice-studio-roles', JSON.stringify(r));
    const d = indexedDB.open('bodice-studio-sync', 1); d.onsuccess = () => { const q = d.result.transaction('kv', 'readwrite').objectStore('kv').put(p, 'place'); q.onsuccess = () => { d.result.close(); done(); }; };
  }), [roles, place]);
  await pg.reload(); await pg.waitForSelector('.view.active .st-split');
}
/** What `reopened` needs for a phone a seamstress uses, a designer, or who keeps the books. */
export const SEAMSTRESS = [{ owner: 'seamstress' }, { state: 'in', role: 'seamstress', user: 'x', gen: 0 }], DESIGNER = [{ owner: 'designer' }, { state: 'in', role: 'designer', user: 'x', gen: 0 }], ACCOUNTING = [{ owner: 'accounting' }, { state: 'in', role: 'accounting', user: 'x', gen: 0 }];

/** Where each list is: in the tabs of who keeps the books, and in an atelier's. */
const BOOKS = { clients: ['sales', 'customers'], invoices: ['sales', 'invoices'], estimates: ['sales', 'estimates'], expenses: ['expenses', 'expenses'], bills: ['expenses', 'bills'], vendors: ['expenses', 'vendors'], reports: ['reports'], orders: ['atelier', 'orders'], designs: ['atelier', 'designs'], costings: ['atelier', 'costing'], materials: ['atelier', 'materials'], growth: ['atelier', 'growth'] };
const WORK = { clients: ['clients', 'clients'], designs: ['clients', 'designs'], orders: ['orders'] };
const V = '.view.active', HERE = '.st-split.has-page .st-main, .view.active .st-split:not(.has-page) .st-side'; // the page that is open, or the tab's list

/** The hands of the person at page `pg` (its context has `listen`); `tag` names them. */
export function hands(pg, tag = 'studio') {
  pg.setDefaultTimeout(15000);
  const wait = async (what, fn, arg, timeout = 15000) => { try { await pg.waitForFunction(fn, arg, { timeout }); } catch { throw new Error(`${tag}: waited for ${what}; ${await it.where()}`); } };
  const it = {
    pg,
    /** Where the person is, in a line: the tab, the page, what is wrong in a form, and what was said last. */
    where: () => pg.evaluate(() => { const v = document.querySelector('.view.active'), m = v?.querySelector('.st-main'); return `on ${v?.id} [${m?.dataset.page ?? ''}] "${m?.querySelector('.st-h')?.textContent ?? ''}", wrong "${[...(v?.querySelectorAll('.st-wrong') ?? [])].filter((x) => !x.hidden).map((x) => x.textContent).join(' | ')}", said ${JSON.stringify((window.said ?? []).slice(-3))}`; }),
    /** The page on screen: '' for the tab's list. */
    page: () => pg.evaluate((s) => document.querySelector(`${s} .st-main`)?.dataset.page ?? '', V),
    /** Wait until page `name` is on screen ('' for the list), the one whose title has `title`. */
    on: (name, title = '') => wait(`page ${name || '(the list)'} ${title}`, ([s, n, t]) => { const m = document.querySelector(`${s} .st-main`); return !!m && (m.dataset.page ?? '') === n && (!t || !!m.querySelector('.st-h')?.textContent.includes(t)); }, [V, name, title]),
    /** What is on screen says; `sel`: a part of it. */
    text: (sel = HERE) => pg.textContent(`${V} ${sel}`),
    /** Wait until `sel` on screen says `t`. */
    shows: (t, sel = HERE) => wait(`"${t}" in ${sel}`, ([s, x]) => [...document.querySelectorAll(s)].some((e) => e.textContent.includes(x)), [`${V} ${sel}`, t]),
    gone: (sel) => wait(`${sel} to go`, (s) => ![...document.querySelectorAll(s)].some((e) => e.offsetParent), `${V} ${sel}`),
    /** Wait for a message that has `t`. */
    says: (t, timeout = 20000) => wait(`the message "${t}"`, (x) => window.said.some((y) => y.includes(x)), t, timeout),
    last: () => pg.evaluate(() => window.said.at(-1)),
    /** Do `act`, and wait for a message with `t` that is new. */
    hear: async (act, t) => { await pg.evaluate(() => { const m = document.querySelector('#toast .toast-msg'); if (m) m.textContent = ''; }); await pg.evaluate(() => { window.said.length = 0; }); await act(); await it.says(t); },
    /** Tap what is seen at `sel`, and wait for a new message with `t`. */
    tap: (sel, t) => it.hear(() => pg.locator(`${sel}:visible`).first().click(), t),
    /** Tap what is seen at `sel` on this screen. */
    press: (sel, text = '') => pg.locator(`${V} ${sel}:visible`, text ? { hasText: text } : {}).first().click(),
    /** The list of tab `t`, at its part `part`: a tap on the tab, and a second one when a page is open there. */
    tab: async (t, part = '') => {
      if (!await pg.isVisible(`#view-st-${t}.active`)) { await pg.click(`.tab[data-st=${t}]`); await pg.waitForSelector(`#view-st-${t}.active .st-split`); await wait(`tab ${t}`, (x) => document.querySelector(`#st-${x}`).session, t); }
      if (await it.page()) { await pg.click(`.tab[data-st=${t}]`); await it.on(''); }
      if (part) { await it.press(`.st-seg button[data-v=${part}]`); await pg.waitForSelector(`${V} .st-seg button[data-v=${part}].on`); }
    },
    /** The list of `what`, wherever this person has it. */
    list: async (what) => it.tab(...((await pg.isVisible('.tab[data-st=sales]')) ? BOOKS : WORK)[what]),
    /** Choose `value` in the filter `name` above a list (on a phone the others are there once asked for). */
    filter: async (name, value) => { const f = pg.locator(`${V} [name="f-${name}"]`).first(); if (!await f.isVisible()) await it.press('.st-more-filters'); await f.selectOption(value); },
    /** Tap the row that opens page `name` (the one that says `text`), and wait for that page. */
    open: async (name, text = '', title = '') => { await it.press(`.st-to-${name}`, text); await it.on(name, title); },
    /** Go back with the app's own button, to page `name` ('' for the list): once it is drawn, also where a page of the same name was open over it. */
    back: async (name = '', title = '') => { await pg.evaluate((v) => { document.querySelector(`${v} .st-main`).dataset.was = ''; }, V); await pg.click(`${V} .st-back`); await pg.waitForFunction((v) => !document.querySelector(`${v} .st-main[data-was]`), V); await it.on(name, title); },
    /**
     * From a page with a client's measurements: to the Dressmaker, where they are taken, type `values` there ({ bust: '36' }: by
     * the drafting's key; { Neck: '14' }: another one, by its name), and back to the same page.
     */
    measure: async (values) => {
      const was = await it.page(); await it.press('.st-measure-there'); await pg.waitForSelector('#view-measure.active');
      for (const [k, v] of Object.entries(values)) {
        let f = pg.locator(`[id="f-${k}"]`);
        if (!await f.count()) { if (!await pg.evaluate(() => document.getElementById('more').open)) await pg.click('#more > summary'); await pg.waitForSelector('#more-fields label'); f = pg.locator('#more-fields label', { has: pg.locator(`.cell-label:text-is("${k}")`) }).locator('input'); }
        await f.fill(v); await f.press('Tab');
      }
      await pg.click('#measure-back'); await it.on(was);
    },
    /** Find at the top of the tab, with `text` typed. */
    find: async (text) => { await pg.click(`${V} .st-tool-find`); await it.on('find'); await pg.fill(`${V} .st-find-all`, text); },
    /** Add at the top of the tab, then the form `name` (the row that says `text`). */
    add: async (name, text = '') => { await pg.click(`${V} .st-tool-add`); await it.on('add'); await it.open(name, text); },
    /** Type into the fields on the page by their names: text, a choice, or a tick (true or false). */
    fill: async (values, within = `${V} .st-main`) => {
      for (const [k, v] of Object.entries(values)) {
        const f = pg.locator(`${within} [name="${k}"]`).first(), kind = await f.evaluate((e) => (e.tagName === 'SELECT' ? 'choice' : e.type === 'checkbox' ? 'tick' : e.type === 'radio' ? 'one' : 'text'));
        if (kind === 'choice') await f.selectOption(v); else if (kind === 'one') await pg.locator(`${within} [name="${k}"][value="${v}"]`).check(); else if (kind === 'tick') await f.setChecked(v); else await f.fill(v);
      }
    },
    value: (name, within = `${V} .st-main`) => pg.locator(`${within} [name="${name}"]`).first().inputValue(),
    /** Save the form on the page; it says `t`. */
    save: (t) => it.tap(`${V} .st-main form [type=submit]`, t),
    /** Try to save the form on the page, which refuses and says `t` under its button; whether the focus is on field `name`, and marked. */
    refused: async (t, name) => {
      await pg.locator(`${V} .st-main form [type=submit]`).first().click();
      await wait(`the form to refuse: "${t}"`, ([s, x]) => [...document.querySelectorAll(s)].some((e) => !e.hidden && e.textContent.includes(x)), [`${V} .st-wrong`, t]);
      return pg.evaluate((n) => document.activeElement.name === n && document.activeElement.getAttribute('aria-invalid') === 'true', name);
    },
    /** What a tap on `sel` saves as a file: { name, bytes }. */
    file: async (sel) => { const [d] = await Promise.all([pg.waitForEvent('download'), pg.locator(`${V} ${sel}:visible`).first().click()]); return { name: d.suggestedFilename(), path: await d.path() }; },
    /** Choose `files` in the picker that a tap on `sel` opens. */
    choose: async (sel, files) => { const [c] = await Promise.all([pg.waitForEvent('filechooser'), pg.locator(`${V} ${sel}:visible`).first().click()]); await c.setFiles(files); },
    /** Answer the app's next question with `yes`; the questions it asked are in the list this returns. */
    answer: (yes) => { const asked = []; pg.once('dialog', async (d) => { asked.push(d.message()); if (yes) await d.accept(); else await d.dismiss(); }); return asked; },
  };
  return it;
}
