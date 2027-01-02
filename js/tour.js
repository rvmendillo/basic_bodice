// The interactive walkthrough (1.41.0, story 10.11): a guided tour of each layout, loaded on first use. Each step
// points at one control, says what it does, and waits for you to use it, or for Next; "Show me" does it for you. The
// tour only moves between screens: it never changes your measurements, profiles or settings. The same steps are the
// in-app instructions (About › How to use).

/** Its own styles (css/tour.css), loaded with it: resolves once they apply (or failed: the tour still works). */
export const ready = !globalThis.document ? Promise.resolve() : new Promise((resolve) => {
  const link = document.createElement('link');
  link.rel = 'stylesheet'; link.href = new URL('../css/tour.css', import.meta.url).href;
  link.onload = link.onerror = () => resolve();
  document.head.append(link);
});

/** Each layout's steps: the screen (view), the control (target), what to say, and `act`: 'click' moves on once you tap the control. */
export const TOURS = Object.freeze({
  dressmaker: Object.freeze([
    { view: 'view-measure', target: '#view-measure .seg-mode', title: 'Three layouts', text: 'Dressmaker, Designer or Studio: the tabs change to fit your work. Switch any time.' },
    { view: 'view-measure', target: '#fields .cell', title: 'Your measurements', text: 'Type each one in inches (36 1/2 works). In grey: the class sample, until you type the client\'s own. The pattern is drafted again as you type.' },
    { view: 'view-measure', target: '#btn-style', title: 'Choose a style', text: 'The bodice and skirt blocks from the class notes, and the styles drafted from them.' },
    { view: 'view-measure', target: '.tab[data-view="view-steps"]', title: 'Draft', text: 'Every step of the draft, with its numbers. Tap Draft.', act: 'click' },
    { view: 'view-steps', target: '#btn-see-pattern', title: 'See the pattern', text: 'The pieces, drawn to scale. Tap it.', act: 'click' },
    { view: 'view-pattern', target: '#pattern-canvas', title: 'The pattern', text: 'Pinch or use the buttons to zoom. Labels, guides and seam allowance are below it.' },
    { view: 'view-pattern', target: '.tab[data-view="view-cut"]', title: 'Cut', text: 'What to cut and how much fabric to buy. Tap Cut.', act: 'click' },
    { view: 'view-cut', target: '#cut-table', title: 'What to cut', text: 'Each piece, how many, and which go on the fold.' },
    { view: 'view-cut', target: '#btn-table', title: 'At the cutting table', text: 'Big type, one piece at a time, and the screen kept awake while you cut.' },
    { view: 'view-cut', target: '.tab[data-view="view-clients"]', title: 'Your clients', text: 'A profile for each client, with the next fitting and your notes. The Studio has the same clients. That is the tour: About › Take the tour shows it again.' },
  ]),
  designer: Object.freeze([
    { view: 'view-styles', target: '#view-styles .seg-mode', title: 'Three layouts', text: 'Dressmaker, Designer or Studio: the tabs change to fit your work. Switch any time.' },
    { view: 'view-styles', target: '#lookbook', title: 'Your lookbook', text: 'Each style of a family, drawn. Tap one to make it yours; tick Compare on up to three.' },
    { view: 'view-styles', target: '.tab[data-view="view-design3d"]', title: '3D', text: 'Try the style on the person made from your measurements. Tap 3D.', act: 'click' },
    { view: 'view-design3d', target: '#d3-swatches', title: 'Fabric colours', text: 'Change the colour, the style and its length, then See it on the person. Nothing is uploaded.' },
    { view: 'view-design3d', target: '.tab[data-view="view-spec"]', title: 'Spec sheet', text: 'Points of measure, pieces, materials and the sizes graded. Tap Spec.', act: 'click' },
    { view: 'view-spec', target: '#spec-grade', title: 'Sizes graded', text: 'From your base size by your own grade rules (the class notes give none). Each size is drafted again from its own measurements.' },
    { view: 'view-spec', target: '#spec-pdf', title: 'Share the spec', text: 'The spec sheet as a PDF, with the pattern.' },
    { view: 'view-spec', target: '.tab[data-view="view-export"]', title: 'Export', text: 'PDF to print at home or 1:1, PNG, SVG and DXF-AAMA for CAD. That is the tour: About › Take the tour shows it again.' },
  ]),
  /** The Studio of who makes the garments. */
  studio: Object.freeze([
    { view: 'view-st-today', target: '#view-st-today .seg-mode', title: 'Three layouts', text: 'Dressmaker, Designer or Studio: the tabs change to fit your work. Switch any time.' },
    { view: 'view-st-today', target: '#st-today .st-cards', title: 'Today', text: 'What is next: fittings, deliveries, and the work assigned to you. Tap a line to open it.' },
    { view: 'view-st-today', target: '#view-st-today .st-tools', title: 'Find and Add', text: 'At the top of every tab. Find knows every name, number, fabric and place. + adds a fitting or a check, first what belongs to what is open.' },
    { view: 'view-st-today', target: '.tab[data-view="view-st-clients"]', title: 'Clients', text: 'The same clients as the Dressmaker\'s, with the same measurements and next fitting. Tap Clients.', act: 'click' },
    { view: 'view-st-clients', target: '#st-clients .st-seg', title: 'Clients and designs', text: 'Tap a client for their measurements, orders and designs, and what you drafted for them. Back, at the top or with a swipe, leads to where you were.' },
    { view: 'view-st-today', target: '.tab[data-view="view-st-orders"]', title: 'Orders', text: 'Every garment that is being made. Tap Orders.', act: 'click' },
    { view: 'view-st-orders', target: '#st-orders .st-order-list', title: 'Each garment', text: 'Tap one for its stage, its measurements, the fittings and the quality check.' },
    { view: 'view-st-today', target: '#view-st-today .st-tool-settings', title: 'Settings', text: 'Your role, your organization, and the sync with its other devices. That is the tour: About › Take the tour shows it again.' },
  ]),
  /** The Studio of who keeps the books: the owner and accounting. */
  books: Object.freeze([
    { view: 'view-st-today', target: '#view-st-today .seg-mode', title: 'Three layouts', text: 'Dressmaker, Designer or Studio: the tabs change to fit your work. Switch any time.' },
    { view: 'view-st-today', target: '#st-today .st-tiles', title: 'Dashboard', text: 'Where the business stands: what waits for you, profit, what customers owe, the money in each place. Tap a month in a chart, a bar or a line to see what it counts.' },
    { view: 'view-st-today', target: '#view-st-today .st-tools', title: 'Find and New', text: 'At the top of every tab. Find knows every name, number, fabric and place, such as backup. New records anything: a payment, an estimate, an expense, a bill.' },
    { view: 'view-st-today', target: '.tab[data-view="view-st-sales"]', title: 'Sales', text: 'Invoices, estimates and customers. Tap Sales.', act: 'click' },
    { view: 'view-st-sales', target: '#st-sales .st-seg', title: 'Invoices and payments', text: 'Every order with a price is an invoice: open one and tap Receive payment. Above each list you filter and sort it; under it is the total.' },
    { view: 'view-st-sales', target: '#st-sales .st-seg button[data-v=estimates]', title: 'The quotation document', text: 'Under Estimates, open one and tap Open the PDF: the design\'s photo, the price and the terms, ready to send or print. Once approved it becomes an order, with its invoice.' },
    { view: 'view-st-sales', target: '.tab[data-view="view-st-expenses"]', title: 'Expenses', text: 'What you spent, the bills, and your vendors. Tap Expenses.', act: 'click' },
    { view: 'view-st-expenses', target: '#st-expenses .st-seg', title: 'Expenses and bills', text: 'Record what you pay, or a bill to pay later. The rent, and whatever else comes back, is proposed on its day under Recurring expenses.' },
    { view: 'view-st-expenses', target: '.tab[data-view="view-st-reports"]', title: 'Reports', text: 'The books keep themselves. Tap Reports.', act: 'click' },
    { view: 'view-st-reports', target: '#st-reports .st-columns', title: 'The books', text: 'Each for any period, and as a table. Here you reconcile with the bank, close a month, and read the Audit Log: who did what, and how to bring back what was deleted.' },
    { view: 'view-st-reports', target: '.tab[data-view="view-st-atelier"]', title: 'Atelier', text: 'The work itself. Tap Atelier.', act: 'click' },
    { view: 'view-st-atelier', target: '#st-atelier .st-seg', title: 'Costing to delivery', text: 'Orders, designs, costings, materials, posts. A costing works out the price from materials, labor and overhead. The customer never sees these figures.' },
    { view: 'view-st-today', target: '#view-st-today .st-tool-settings', title: 'Settings', text: 'Your other devices, prices, stages and the backup, in one place. That is the tour: About › Take the tour shows it again.' },
  ]),
});
export const tourOf = (layout) => (Object.hasOwn(TOURS, layout) ? TOURS[layout] : TOURS.dressmaker);

const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const button = (cls, text, label) => { const b = make('button', cls, text); b.type = 'button'; if (label) b.setAttribute('aria-label', label); return b; };

/**
 * Run the tour of `layout`: only the steps on tabs this person has (the Studio's follow the role). `app.showView(id)` moves
 * between screens; `app.onEnd(finished)` is told how it ended. Returns { stop }.
 */
export function startTour(layout, app) {
  const has = (view) => !document.querySelector(`.tab[data-view="${view}"]`)?.hidden;
  const toTab = (s) => /^\.tab\[data-view="([^"]+)"/.exec(s.target)?.[1]; // the tab a step asks for: it can be tapped from any other
  const steps = tourOf(layout).filter((s) => { const tab = toTab(s); return has(tab ?? s.view); });
  const root = make('div', 'tour'), ring = make('div', 'tour-ring'), card = make('div', 'tour-card');
  card.setAttribute('role', 'dialog'); card.setAttribute('aria-labelledby', 'tour-title'); card.setAttribute('aria-describedby', 'tour-text');
  const count = make('p', 'tour-count'), title = make('h2', 'tour-title'), text = make('p', 'tour-text');
  title.id = 'tour-title'; text.id = 'tour-text'; text.setAttribute('aria-live', 'polite');
  const back = button('tour-back', 'Back'), show = button('tour-show', 'Show me'), next = button('tour-next', 'Next'), close = button('tour-close', '×', 'End the tour');
  const bar = make('div', 'tour-buttons'); bar.append(back, show, next);
  card.append(close, count, title, text, bar);
  root.append(ring, card);
  document.body.append(root);
  let i = -1, target = null, unwait = () => {}, drawn = null;
  const place = () => {
    const r = target?.getBoundingClientRect();
    const seen = !!r && r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight; // shown, and on screen
    ring.hidden = !seen;
    if (seen) Object.assign(ring.style, { top: `${r.top - 6}px`, left: `${r.left - 6}px`, width: `${r.width + 12}px`, height: `${r.height + 12}px` });
    const h = card.offsetHeight, below = !seen || r.bottom + 16 + h <= innerHeight;
    const top = below ? (seen ? r.bottom + 16 : innerHeight - h - 16) : r.top - 16 - h;
    card.style.top = `${Math.max(8, Math.min(top, innerHeight - h - 8))}px`; // always on screen
  };
  const go = (k) => {
    unwait(); drawn?.disconnect();
    i = Math.max(0, Math.min(k, steps.length - 1));
    const s = steps[i];
    if (has(s.view) && !document.getElementById(s.view).classList.contains('active')) app.showView(s.view);
    const find = () => { target = document.querySelector(s.target); target?.scrollIntoView({ block: 'center', behavior: 'instant' }); };
    find();
    drawn = new MutationObserver(() => { if (!target?.isConnected) { find(); place(); } }); // the Studio's screens are drawn a moment later, in the place of what was there
    drawn.observe(document.getElementById(s.view), { childList: true, subtree: true });
    count.textContent = `${i + 1} of ${steps.length}`; title.textContent = s.title; text.textContent = s.text;
    back.disabled = i === 0;
    next.textContent = i === steps.length - 1 ? 'Done' : 'Next';
    show.hidden = s.act !== 'click';
    if (s.act === 'click' && target) {
      const moved = () => setTimeout(() => go(i + 1), 0); // after the app has handled the tap
      target.addEventListener('click', moved, { once: true });
      unwait = () => target.removeEventListener('click', moved);
    } else unwait = () => {};
    place();
    next.focus({ preventScroll: true });
  };
  const stop = (finished = false) => {
    unwait(); drawn?.disconnect();
    removeEventListener('resize', place); removeEventListener('scroll', place, true); removeEventListener('keydown', key);
    root.remove();
    app.onEnd(finished);
  };
  const key = (e) => { if (e.key === 'Escape') stop(false); };
  back.onclick = () => go(i - 1);
  next.onclick = () => (i === steps.length - 1 ? stop(true) : go(i + 1));
  show.onclick = () => target?.click(); // the tap it waits for: it moves on by itself
  close.onclick = () => stop(false);
  addEventListener('resize', place); addEventListener('scroll', place, true); addEventListener('keydown', key);
  go(0);
  return { stop };
}

/** About › How to use: the tours' steps as instructions, under `box`. */
export function renderHelp(box) {
  const part = (name, steps) => {
    const list = make('ol', 'help-steps');
    list.append(...steps.map((s) => { const li = make('li'); li.append(make('b', '', s.title), document.createTextNode(` ${s.text}`)); return li; }));
    return [make('h3', 'help-title', name), list];
  };
  box.replaceChildren(...part('Dressmaker', TOURS.dressmaker), ...part('Designer', TOURS.designer), ...part('Studio, for the owner and accounting', TOURS.books), ...part('Studio, for who makes the garments', TOURS.studio));
}
