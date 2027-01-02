// The measurements the Studio keeps for a client (story 11.0 §1C), with the drafting's own names where they are the same.
export const MEASURES = Object.freeze([
  ['bust', 'Bust'], ['highBust', 'High bust'], ['underbust', 'Underbust'], ['waist', 'Waist'], ['shoulderWidth', 'Shoulder width'], ['shoulderToBust', 'Shoulder to bust'],
  ['shoulderToWaist', 'Shoulder to waist'], ['backWidth', 'Back width'], ['frontWidth', 'Front width'], ['armholeDepth', 'Armhole depth'], ['neck', 'Neck'],
  ['sleeveLength', 'Sleeve length'], ['upperArm', 'Upper arm'], ['wrist', 'Wrist'], ['highHip', 'High hip'], ['hip', 'Full hip'], ['waistToHip', 'Waist to hip'],
  ['waistToKnee', 'Waist to knee'], ['waistToFloor', 'Waist to floor'], ['crotchDepth', 'Crotch depth'], ['inseam', 'Inseam'], ['outseam', 'Outseam'],
  ['thigh', 'Thigh'], ['knee', 'Knee'], ['hemCirc', 'Hem circumference'],
]);
/** The parts of the body they are taken on, so the form is not one long list. */
export const MEASURE_GROUPS = Object.freeze([['Upper body', MEASURES.slice(0, 14)], ['Lower body', MEASURES.slice(14)]]);
export const measureName = (k) => MEASURES.find(([q]) => q === k)?.[1] ?? k.replace('custom:', '');
