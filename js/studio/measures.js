// The names and the order of a client's measurements in the Studio's dated sets (story 11.0 §1C, 11.5). They are all taken in the
// Dressmaker: what the drafting asks for (drafting.js), and the others (js/measures.js).
import { MEASURES, OWN } from '../measures.js';
import { BLOCK, draftName } from './drafting.js';
export { MEASURES };

export const measureName = (k) => MEASURES.find(([q]) => q === k)?.[1] ?? draftName(k) ?? k.replace(OWN, '');
const ORDER = [...MEASURES, ...BLOCK].map(([k]) => k), place = (k) => (ORDER.includes(k) ? ORDER.indexOf(k) : k.startsWith('draft:') ? ORDER.length : ORDER.length + 1);
/** The keys of measurements in the order they are taken: the Studio's, the drafting's, a style's, then any other. */
export const inOrder = (keys) => [...keys].sort((a, b) => place(a) - place(b));
