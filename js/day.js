/** The day of `d` (now, by default) where the person is, as YYYY-MM-DD: not the UTC day, which is still yesterday in the Philippines until 8 in the morning. */
export const today = (d = new Date()) => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** A day as it is read in a list: "Dec 27", with the year when it is not `now`'s; '' for none. */
export const shortDay = (iso, now = today()) => { if (!iso) return ''; const [y, m, d] = iso.split('-').map(Number); return `${MONTHS[m - 1]} ${d}${iso.slice(0, 4) === now.slice(0, 4) ? '' : `, ${y}`}`; };
/** "14:30" as "2:30 PM"; '' for none. */
export const clockTime = (time) => { if (!time) return ''; const [h, m] = time.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
/** The day `n` days after `iso` (before it, when negative). */
export const plusDays = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
