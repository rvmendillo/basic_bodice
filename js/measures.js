// What an atelier measures on a client (stories 11.0 §1C and 11.5; specs measurements, studio-atelier). All of it is taken in one
// place, the Dressmaker's Measure: what the drafting asks for, and besides that neck, wrist, inseam and the like, and any of
// one's own. Those others stay with the client's profile, the Studio has them too, and the pattern does not use them.
import { FIELDS } from './calc.js';

const UP = 'Upper body', LOW = 'Lower body';
/** [key, name, part of the body, the drafting's own keys for the same measurement], in the order they are taken. */
export const MEASURES = Object.freeze([
  ['bust', 'Bust', UP, ['bust']], ['highBust', 'High bust', UP], ['underbust', 'Underbust', UP], ['waist', 'Waist', UP, ['waist']], ['shoulderWidth', 'Shoulder width', UP], ['shoulderToBust', 'Shoulder to bust', UP],
  ['shoulderToWaist', 'Shoulder to waist', UP], ['backWidth', 'Back width', UP], ['frontWidth', 'Front width', UP], ['armholeDepth', 'Armhole depth', UP], ['neck', 'Neck', UP],
  ['sleeveLength', 'Sleeve length', UP], ['upperArm', 'Upper arm', UP], ['wrist', 'Wrist', UP], ['highHip', 'High hip', LOW], ['hip', 'Full hip', LOW, ['hip']], ['waistToHip', 'Waist to hip (waist-hip level)', LOW, ['waistHipLevel']],
  ['waistToKnee', 'Waist to knee', LOW, ['waistKnee', 'kneeLevel']], ['waistToFloor', 'Waist to floor', LOW], ['crotchDepth', 'Crotch depth (riser)', LOW, ['riser']], ['inseam', 'Inseam', LOW], ['outseam', 'Outseam', LOW],
  ['thigh', 'Thigh', LOW], ['knee', 'Knee', LOW], ['hemCirc', 'Hem circumference', LOW],
].map(Object.freeze));
/** Those the blocks do not ask for. Two of them some styles draft with: they are kept among the drafting's, so that such a style begins with the client's own. */
export const MORE = Object.freeze(MEASURES.filter(([, , , drafted = []]) => !drafted.some((k) => FIELDS.some(([f]) => f === k))));
/** One of a person's own, by its name: "custom:Nape to waist". */
export const OWN = 'custom:';
/** The keys that are kept in a profile's `body`, beside the drafting's in `m`. */
export const BODY_KEYS = new Set(MEASURES.filter(([, , , drafted]) => !drafted).map(([k]) => k));
/** Before such a key where it stands among the drafting's (js/studio/drafting.js allOf). */
export const IN_BODY = 'body:';
