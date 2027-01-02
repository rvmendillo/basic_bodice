// When the next fitting is (story 11.5; spec studio-production): an appointment is arranged in an order, with the fitting
// before it, or for the client alone, as the Dressmaker does. A client has one next fitting, the first of all of them. Pure.

/** An order's next appointment, from its fittings `fits`: the last one arranged, unless a fitting was recorded on that day or later; or null. */
export function nextOf(fits) {
  const next = fits.filter((f) => f.next).sort((a, b) => a.date.localeCompare(b.date)).at(-1);
  return next && !fits.some((f) => f.date >= next.next) ? next : null;
}
/**
 * The next fitting of `client` from `day` on: { on, time, order?, fitting? (the record that arranged it) }, or null. `orders`:
 * those being made; `fits(order)`: the fittings of one.
 */
export function clientFitting(client, { orders, fits, day }) {
  const all = orders.filter((o) => o.client === client.id && !o.archived && o.stage !== 'Delivered').map((order) => ({ order, fitting: nextOf(fits(order)) })).filter((x) => x.fitting).map((x) => ({ on: x.fitting.next, time: x.fitting.nextTime ?? '', ...x }));
  if (client.fitting) all.push({ on: client.fitting, time: '' });
  return all.filter((x) => x.on >= day).sort((a, b) => a.on.localeCompare(b.on))[0] ?? null;
}
