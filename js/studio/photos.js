// The photos and sketches of a design or a fitting (story 11.2). Each photo is a record of its own; the design names it in a field
// of its own, so photos added on two devices both stay, and a list never reads them.
const PHOTO = 'photo:';
/** The photos of record `r`, oldest first: [{ key (the field), file (its record) or url (kept inside, before 1.55), w, h }]. */
export const photosOf = (r) => [...(r.image?.url ? [{ key: 'image', ...r.image }] : []),
  ...Object.entries(r).filter(([k, v]) => k.startsWith(PHOTO) && v).map(([key, v]) => ({ key, file: key.slice(PHOTO.length), ...v })).sort((a, b) => String(a.at).localeCompare(String(b.at)))];
/** The field that puts photo record `file` in a design or a fitting. */
export const photoField = (file, { w, h }, at = new Date().toISOString()) => ({ [`${PHOTO}${file}`]: { w, h, at } });
