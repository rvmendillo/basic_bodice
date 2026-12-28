// The style library as the app shell knows it: the picker's list (js/styles/catalog.js, plain data) and a loader for
// the drafting code (js/styles/draft.js and the family modules), which is fetched on first use so the shell stays
// small. Offline, the service worker serves it once it has been used or "Download everything" has stored it.
import { CATALOG } from './catalog.js';
import { onDemand } from '../ondemand.js';

export const FAMILIES = Object.freeze([['bodice', 'Bodice'], ['skirt', 'Skirt'], ['blazer', 'Blazer'], ['sleeve', 'Sleeve'], ['collar', 'Collar'], ['pants', 'Pants'], ['bustier', 'Bustier'], ['stretch', 'Stretch'], ['kids', 'Kids'], ['neckline', 'Neckline']]);
/** The block a family drafts on ('bodice' | 'skirt'): the blazer, sleeves and collars take the bodice measurements. */
export const garmentOf = (family) => (family === 'skirt' || family === 'pants' ? 'skirt' : 'bodice');

export const STYLES = CATALOG;
export const styleById = (id) => STYLES.find((s) => s.id === id) ?? null;
/** The style for an id, or the block of a garment family ('bodice' | 'skirt') for an unknown id. */
export const styleOr = (id, garment) => styleById(id) ?? styleById(garment === 'skirt' ? 'skirt-basic' : 'bodice-basic');
/** Extra measurement fields of a style ([[key, label, default] …]). */
export const styleFields = (id) => styleById(id)?.fields ?? [];

/** The drafting code (js/styles/draft.js), loaded once. After a load that failed (offline, never stored) the next call tries again. */
export const loadStyles = onDemand((again) => import(`./draft.js${again}`));
/** Draft a style that is not a block (see js/styles/draft.js), loading the drafting code first. */
export async function draftStyle(id, m, opt = {}) {
  return (await loadStyles()).draftStyle(id, m, opt);
}
