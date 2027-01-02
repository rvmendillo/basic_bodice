// What is wrong with the screen that is open, as a person would notice it. Both run in the page: the audit of every screen
// (scripts/ui-audit.mjs) and the browser tests use them.

/** What a person would notice on the screen that is open: [[what, where]]. */
export function inspect() {
  const W = document.documentElement.clientWidth, sheet = [...document.querySelectorAll('dialog[open]')].at(-1), box = sheet ?? document.querySelector('.view.active'), found = [];
  const pen = document.createElement('canvas').getContext('2d'), long = (e, s) => { pen.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`; return pen.measureText(e.value || e.placeholder).width > e.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) + 1; };
  const name = (e) => (e.getAttribute('aria-label') || e.value || e.textContent || e.placeholder || e.id || e.className || e.tagName).toString().trim().replace(/\s+/g, ' ').slice(0, 60);
  const seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && e.checkVisibility({ visibilityProperty: true }) && !e.closest('.sr-only, svg'); };
  const around = (e, test) => { for (let x = e.parentElement; x && x !== box.parentElement; x = x.parentElement) if (test(x, getComputedStyle(x))) return x; return null; };
  const slides = (e) => around(e, (x, s) => /auto|scroll/.test(s.overflowX) && x.scrollWidth > x.clientWidth + 1 && x !== box), say = (what, e) => found.push([what, name(e)]);
  if (document.documentElement.scrollWidth > W + 1 || box.scrollWidth > box.clientWidth + 1) found.push(['the page slides sideways', `${Math.max(document.documentElement.scrollWidth, box.scrollWidth)} of ${W}`]);

  const all = [...box.querySelectorAll('*')].filter(seen), lines = (range) => new Set([...range.getClientRects()].filter((r) => r.width > 0.5).map((r) => Math.round(r.top / 4))).size;
  for (const e of all) {
    const style = getComputedStyle(e), r = e.getBoundingClientRect(), texts = [...e.childNodes].filter((n) => n.nodeType === 3 && n.data.trim()), field = e.matches('input:not([type=checkbox], [type=radio], [type=range], [type=file], [type=date], [type=color], [readonly]), textarea:not([readonly])');
    if (!texts.length && !field && !e.matches('button, select, img, canvas')) continue;
    const frame = e.closest('.group, .st-cards, .card');
    if (!slides(e)) {
      if (r.right > W + 1 || r.left < -1) say('runs off the side', e);
      else if (frame && r.right > frame.getBoundingClientRect().right + 1) say('runs out of its box', e);
    }
    if (field ? (e.matches('textarea') ? e.scrollHeight > e.clientHeight + 2 : e.type === 'password' && e.value ? false : long(e, style)) : texts.length && (e.scrollWidth > e.clientWidth + 1 || (style.webkitLineClamp !== 'none' && e.scrollHeight > e.clientHeight + 2)) && style.overflowX !== 'visible' && !/auto|scroll/.test(style.overflowX)) say(field && !e.value ? 'its hint is cut off' : 'is cut off', e);
    if (texts.length && parseFloat(style.fontSize) < 11) say('is written too small', e);
    for (const n of texts) {
      for (const m of n.data.matchAll(/[−-]?₱[\d,]+(?:\.\d+)?|\d[\d,]*\.\d\d(?!\d)|[\p{L}\d]{4,}/gu)) {
        if (n.data.slice(0, m.index).match(/\S*$/)[0].length + n.data.slice(m.index).match(/^\S*/)[0].length > 19) continue; // an id may be broken anywhere
        const g = document.createRange(); g.setStart(n, m.index); g.setEnd(n, m.index + m[0].length);
        if (lines(g) > 1 && style.hyphens !== 'auto') found.push([/^[−₱\d,.-]+$/.test(m[0]) ? 'an amount is broken over two lines' : 'a word is broken over two lines', `${m[0]} in ${name(e)}`]);
      }
    }
  }
  const taps = all.filter((e) => e.matches('button, summary, select, a[href], input:not([type=hidden], [type=range])') && !e.disabled).map((e) => ({ e, r: (e.matches('input, select') && e.closest('label')?.querySelectorAll('input, select').length === 1 ? e.closest('label') : e).getBoundingClientRect() })); // a tap anywhere on a field's label reaches the field
  for (const { e, r } of taps) if (r.height < 43.5 || r.width < 43.5) found.push(['is small to tap', `${name(e)} (${Math.round(r.width)}×${Math.round(r.height)})`]);
  for (const [i, a] of taps.entries()) for (const b of taps.slice(i + 1)) {
    const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
    if (w > 6 && h > 6 && !a.e.contains(b.e) && !b.e.contains(a.e) && getComputedStyle(a.e).position === getComputedStyle(b.e).position && !a.e.closest('.nav-bar, .tabbar, #toast') && !b.e.closest('.nav-bar, .tabbar, #toast')) found.push(['lies over another button', `${name(a.e)} / ${name(b.e)}`]);
  }
  if (!sheet) { // the end of the page, read above the tab bar
    const bar = document.querySelector('.tabbar'), y = scrollY; scrollTo(0, document.documentElement.scrollHeight);
    const last = all.filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim())).map((e) => Math.min(e.getBoundingClientRect().bottom, around(e, (x, s) => /auto|scroll/.test(s.overflowY) && x !== box)?.getBoundingClientRect().bottom ?? Infinity)), top = bar && getComputedStyle(bar).position === 'fixed' ? bar.getBoundingClientRect().top : innerHeight;
    if (last.length && bar?.getBoundingClientRect().width > innerWidth / 2 && Math.max(...last) > top + 1) found.push(['its end is under the tab bar', `${Math.round(Math.max(...last) - top)} px`]);
    scrollTo(0, y);
  }
  return [...new Map(found.map((f) => [f.join('|'), f])).values()];
}

/** Every amount on screen becomes one in the millions (`back`: what it was). Whether there is any. */
export function large(back) {
  window.small ??= new Map();
  if (back === true) { for (const [n, was] of window.small) n.data = was; window.small.clear(); return false; }
  const all = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (all.nextNode()) { const n = all.currentNode, big = n.data.replace(/₱[\d,]+\.\d\d/g, '₱1,234,567.89'); if (big !== n.data) { window.small.set(n, n.data); n.data = big; } }
  return window.small.size > 0;
}
