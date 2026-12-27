## Why
The class notes now cover stretch fabrics, bustiers, pants and children's wear (story 10.8). The app drafts only bodice, skirt, blazer, sleeve and collar styles. The user also wants neckline and sleeve variations; until their notes arrive, common variations are added and marked as not from the class notes.

## What Changes
- New Stretch family: bias bodice block, fitted sleeve, one-piece swimsuit (full, cheeky, Brazilian), butterfly sleeve.
- New Bustier family: contour fit (on Style 4), with cup.
- New Pants family: pleated pants, jeans, bootleg, low waist, jumpsuit, plus pocket, fly and belt-loop pieces.
- New Kids family (cm): skirt block for toddler, children and junior girls with variations; bodice blocks; pants block; sleeve block; grading and enlargement tables.
- Neckline and sleeve variations not from the notes, flagged `fromNotes: false` and badged "Not from class notes".
- Web and native parity; exports and 3D for the new pieces.

## Capabilities
### New Capabilities
- `stretch-styles`: stretch blocks and styles drafted from the notes.
- `bustier-styles`: bustier contour fit and with cup.
- `pants`: pants blocks, styling and details.
- `childrens-wear`: metric children's blocks, variations, grading and enlargement.
### Modified Capabilities
- `style-library`: new families, metric styles, the not-from-notes badge.

## Impact
`js/styles/` (new family modules, `catalog.js`, `index.js`), measurements form, exports, 3D drape, `ios/BodiceKit/Sources/BodiceKit/Styles/`, tests. No change to the vault, lock or user formats.
