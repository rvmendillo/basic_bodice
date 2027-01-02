// Whose client it is (story 11.9; spec organization): in an organization of several owners each client has the names of the
// people it belongs to: who added it, or brought it along; two, when both had the same one. Anybody who works with clients may
// change that. Where clients belong to several people, a list shows all of them, one's own, or those in common. Pure.
const plain = (s) => String(s ?? '').trim().toLowerCase();
/** The name of the person in the app, as the others read it; '' where nobody is signed in. */
export const myName = (S) => S.ctx.people?.().find((p) => p.id === S.user)?.name ?? '';
/** Whether client `c` belongs to `me` (also to others, maybe). */
export const isMine = (c, me) => !!me && (c.whose ?? []).some((n) => plain(n) === plain(me));
/** `c` belongs to `me` too: its names then, or null when they have it already. */
export const withMe = (c, me) => (!me || isMine(c, me) ? null : [...(c.whose ?? []), me]);
/** The names of everyone `clients` belong to, each once, in order; `more`: names to choose from besides. */
export const everyone = (clients, more = []) => [...new Map([...clients.flatMap((c) => c.whose ?? []), ...more].filter(Boolean).map((n) => [plain(n), n])).values()].sort((a, b) => a.localeCompare(b));
/** Whether there is anything to tell apart for `me`: some client belongs to somebody else. */
export const several = (clients, me) => everyone(clients).some((n) => plain(n) !== plain(me));
/** What a list of clients can show: [[value, name]]; '' is all of them. */
export const SHOW = Object.freeze([['mine', 'Mine'], ['both', 'In common']].map(Object.freeze));
export const shownAs = (c, v, me) => (v === 'mine' ? isMine(c, me) : v === 'both' ? (c.whose ?? []).length > 1 : true);
