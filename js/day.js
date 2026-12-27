/** The day of `d` (now, by default) where the person is, as YYYY-MM-DD: not the UTC day, which is still yesterday in the Philippines until 8 in the morning. */
export const today = (d = new Date()) => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
