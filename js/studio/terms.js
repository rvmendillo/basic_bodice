// What things are called (story 11.7; spec studio-screens): the owner and accounting read the words of QuickBooks, everyone else an
// atelier's. Only on screen: what a client gets stays a quotation and a statement of account, and no record knows of it.
import { keepsBooks } from './roles.js';

const cap = (s) => s[0].toUpperCase() + s.slice(1);
/** { client: 'customer', clients: 'customers', Client: 'Customer', Clients: 'Customers', … } for each pair. */
const words = (pairs) => Object.freeze(Object.fromEntries(Object.entries(pairs).flatMap(([k, w]) => [[k, w], [`${k}s`, `${w}s`], [cap(k), cap(w)], [`${cap(k)}s`, `${cap(w)}s`]])));
const ATELIER = words({ client: 'client', quotation: 'quotation', supplier: 'supplier' }), BOOKS = words({ client: 'customer', quotation: 'estimate', supplier: 'vendor' });
/** A text of the app in the words `t`: "Delete this client" is "Delete this customer" to an accountant. Never for what a person typed. */
export const inTerms = (t, text) => text.replace(/\b(client|quotation|supplier)s?\b/gi, (w) => t[w] ?? w);
/** The words that `role` reads, for the screens that every role has. */
export const termsFor = (role) => (keepsBooks(role) ? BOOKS : ATELIER);
