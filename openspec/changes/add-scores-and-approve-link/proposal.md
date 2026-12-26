## Why
The user asked:
- to raise the web app's security score to 100, measured holistically across all scorings and other practices, while devices already approved keep working;
- for new devices to skip the authenticator code by default;
- for a registration to be approved by scanning a QR code or opening a link (story 10.1 and story 10.2).

## What Changes
- **The scores:**
  - Lighthouse runs on the built site in every category, mobile and desktop, and CI checks it (`scripts/lighthouse.mjs`).
  - The page draws its lock screen before any code runs, the page can be zoomed, and the geometry kernels load only when used.
  - Best Practices, Accessibility and SEO are 100; Performance is 100 on desktop and 98 on mobile.
  - The header-based scores are capped by GitHub Pages, and `docs/security.md` records that.
- **The authenticator code:** "Also need the authenticator code" starts off for a new approval. Existing approvals keep their setting.
- **Approve link and QR code:**
  - A registration shows a QR code and an approve link (`#approve=`).
  - On an approved device, the link fills in Approve a registration, names who the request is from, and clears the address.
  - Approving still needs the notes unlocked and a tap.

## Impact
- Web app: `index.html`, `js/app.js`, `js/dxf.js`, `js/geometry.js`, `css/styles.css`, `scripts/build-pages.mjs`, `scripts/lighthouse.mjs`, CI.
- No change to the vault, the users file, the lock record or device keys. The site stays at the same address.
