// Messages to a client (story 11.2; spec studio-growth): an appointment reminder, an order update, ready for pick-up, and a
// balance, as text the owner reads, changes and sends from the share sheet (Messenger, Viber, SMS). Nothing is sent by the app.
import { php, cmp, ZERO } from './money.js';
import { BUSINESS, longDate } from './quote.js';
import { clockTime } from '../day.js';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** "Saturday, January 10, 2027", and the time when there is one ("2:30 PM"). */
export function when(iso, time = '') {
  return `${DAYS[new Date(`${iso}T00:00:00Z`).getUTCDay()]}, ${longDate(iso)}${time ? ` at ${clockTime(time)}` : ''}`;
}
const first = (name) => String(name ?? '').trim().split(/\s+/)[0] || 'there';
const garment = (o) => (o.garment && o.garment !== 'Custom garment' ? `your ${o.garment.charAt(0).toLowerCase()}${o.garment.slice(1)}` : 'your garment');
const letter = (o, ...lines) => [`Hello ${first(o.clientName)}! This is ${BUSINESS}.`, ...lines, 'Thank you!'].join('\n\n');

/** What can be written about an order: [[kind, name]]. A balance only for a role that sees money. */
export const KINDS = Object.freeze([['reminder', 'Appointment reminder'], ['update', 'Order update'], ['ready', 'Ready for pick-up'], ['balance', 'Balance']]);
/**
 * The text of one: `o` the order, `fitting` the next appointment ({ next, nextTime }), `owed` its receivable (or null).
 */
export function messageOf(kind, o, { fitting = null, owed = null } = {}) {
  if (kind === 'reminder') return letter(o, `A reminder of your fitting for ${garment(o)}${fitting ? ` on ${when(fitting.next, fitting.nextTime)}` : ''}.`, 'Please tell us if you need another time.');
  if (kind === 'ready') return letter(o, `Good news: ${garment(o)} (order ${o.number}) is ready.`, 'When would you like to pick it up?');
  if (kind === 'balance') return letter(o, `For order ${o.number} we have received ${php(owed?.paid ?? ZERO)}. The balance is ${php(owed?.balance ?? ZERO)}${owed?.due && cmp(owed.balance, ZERO) > 0 ? `, due on ${longDate(owed.due)}` : ''}.`);
  return letter(o, `An update on ${garment(o)} (order ${o.number}): it is now at "${o.stage}".${o.due ? ` We expect to have it ready on ${longDate(o.due)}.` : ''}`);
}
