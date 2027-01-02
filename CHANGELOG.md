# Changelog

All notable changes. Dates are 2026 unless they say otherwise. See [docs/decisions.md](docs/decisions.md) for why each change was made.

## 1.58.0 (2 Jan 2027)
Your devices and your people's devices share everything by themselves, under one organization ID (story 11.9).

**An organization**
- Your Studio becomes the first one by itself and gets an ID such as K7QX-3MPA. It can have a name. Nobody registers again.
- **One approval:** compare one safety code, and choose what the new device gets: only its own backup, or a role. With a role it is in at once. A role later needs no second code.
- **The Dressmaker syncs too:** garment, style, curves, notes, finished steps and materials are the same on the devices of owner, designer and pattern maker. Never a face.
- It syncs after you open the app and after a change, without opening the Studio.

**Two owners, two lists of clients**
- Whoever joins chooses what comes along: everything, only the clients both have, one by one, or nothing. It can be changed later, for all or for one client.
- The same client in both lists becomes one and belongs to both. The list shows all clients, your own, or those in common.
- Orders and money go into the same books, and the app says so before. Two orders with the same number stay two. Prices, stages and closed books stay as the organization has them.

**Several organizations**
- Start as many as you want. One phone can be in several, and opens one at a time, in the Studio and in the Dressmaker. Nothing of one gets into another.
- Your own backup on GitHub has all of them.

## 1.57.0 (2 Jan 2027)
A Studio for someone who knows QuickBooks, with charts. And one passkey for every backup (stories 11.7 and 11.8).

**For the owner and accounting**
- The places and words of QuickBooks Online: **Dashboard, Sales, Expenses, Reports, Atelier**. On an iPad on its side or a computer they are a menu on the left, with **+ New** on top. Everyone else keeps Today, Clients and Orders. Your client still gets a Quotation.
- **Dashboard:** what waits for you, profit and loss, invoices, bank accounts, expenses by kind, garments by stage, fittings and deliveries. **Two charts:** income beside expenses by month, and the money there is. Tap a month for its exact figures, and again for its report.
- **Lists** are filtered, sorted and added up. On a wide screen they are tables with what you can do at the end of each line.
- **Customers:** what each owes, with their invoices, estimates, payments and measurements. Accounting sees them too, without designs.
- **Statement of account:** every invoice and payment with the balance after it, and since when the rest is owed. As a PDF, to send or print.
- **Recurring expenses:** plan the rent once. On its day the Dashboard proposes it, and you confirm it, change it or leave it out.
- **Reconcile** cash, bank and e-wallets with their statements. **Close the books** up to a day: nothing in that time changes any more, unless the owner says why.
- **Reports** for any period, each as a table too: A/R and A/P Aging, General Ledger, Trial Balance and the others. An account's register shows what was reconciled.
- An expense has a payee. The Audit Log says categories, ways to pay and accounts in words.

**One passkey for every backup**
- **Back up to GitHub now** is in the Studio too, under Settings › Save a backup. Your Face ID passkey is all it takes: no passphrase, and no token to type.
- You came in with the passphrase? Until now there was no backup on GitHub for you. Now Face ID is asked for once.
- The Studio's backup file opens with Face ID. A passphrase is optional.
- What About called Copies on GitHub is now **Backup on GitHub**.

**The 3D person is always dressed** (story 12.2)
- Until now the person wore only the garment you drafted: with a skirt the chest was bare, with a bodice everything below it, on the children's bodies too. Now everyone wears a plain grey base garment under it. A child's is a closed top and shorts.
- The two walkthrough videos in `store/video` showed this. They are taken out, and will be recorded again.

**Faster**
- The 3D view opens in less than half the time the first time (story 12.1): its parts load side by side, and the draping takes a third of the time.

**Changed**
- The app that works offline is about 43 KB larger.

## 1.56.0 (2 Jan 2027)
Delete anything, with a log that keeps everything. The Dressmaker's data at work in the Studio. And a copy of your own on GitHub, by itself, that only your Face ID opens (stories 11.4, 11.5 and 11.6).

**Delete, Void, and the Audit log**
- **Delete** is the last row of every page in the Studio. The record leaves lists, totals, stock and books at once. The app first names what goes with it. **Undo** brings all of it back; later, **Find › Deleted records**.
- **Void** takes back a payment, an expense, a bill, a stock move or an entry, with the reason. It stays in the list at ₱0.00, and a month that is over does not change. This was called Cancel. Cancelling an order stays as it was.
- **Money › Books › Audit log** (owner and accounting): who did what, when, with which role and on which phone, and what stood there before and after. Filters, a search, and a table to export. Nobody can change or delete an entry in the app, and what is missing or changed on GitHub is put right.

**The Dressmaker's data in the Studio**
- **Measurements are typed in one place, the Dressmaker.** The Studio shows all of them with their days. **Measure in the Dressmaker** opens the client there, and **‹ Studio** brings you back.
- **Measure › More measurements:** neck, wrist, inseam and the others that only the Studio had, and your own by name. What you typed in the Studio before is there. The pattern does not use them.
- A new client begins with the Size 8 of the class, in grey. Only what you type is taken for the client's. Until now a typed waist made the sample's bust and hip the client's too.
- The client's page shows their garment with its drawing, how far it is drafted, the fabric it needs, your notes and the spec sheet's materials. Each row opens its place.
- A costing offers the garment's name from the draft, and under each fabric how much the draft needs at that fabric's width. One tap uses it. So does taking fabric from stock for an order.
- The next fitting is one day, set in the Dressmaker, with the client, or in an order. Today shows all of them.

**Copies on GitHub**
- An approved phone copies your profiles, settings and Studio to GitHub by itself, encrypted on the phone. It tells you before the first one, and About › **Copies on GitHub** turns it off.
- A lost or cleared phone: approve the new one with the same passkey, and tap **Restore it now**. The owner's phone is the Studio's owner again.
- Kept: the newest copy, and one for each of the last 7 days. Never in it: your 3D face, the app lock, passkeys and keys of the phone.

**Fixed**
- A payment or an expense of last month that you corrected this month counted twice in last month's statements: the wrong amount and the right one. Now last month stays as it was, and this month has the difference. Statements from before become right by themselves.
- On a slow iPhone the app could restart itself once, just after it was opened for the very first time.
- Cut: a wider fabric could be said to need more length than a narrower one. The app now tries several layouts and takes the shortest. About one layout in ten needs less fabric than before.

## 1.55.0 (2 Jan 2027)
The Studio complete, on screens that are easier to get around in (stories 11.0 and 11.2). Every screen of the app was measured and looked at, on an iPhone and an iPad.

**Finding your way in the Studio**
- Every tab shows its lists first. What you open is a page of its own, and **Back**, at the top, says where it goes. A swipe from the edge, or Android's Back, does the same. On an iPad on its side the list stays beside the page.
- **Find** on every tab: a name, a number, a fabric, a phone number, or a place ("backup", "rates").
- **+** on every tab: everything you can add, what belongs to the open page first.
- **Settings** in one place, on Today: sync, people, backup, prices, payment methods, stages, export.
- An order is one short page of rows with their state ("next Jan 4", "₱4,828.50 left").
- What you were typing stays, also when a sync arrives or you go elsewhere and come back.
- A tour of the Studio, and its part in How to use.

**What was missing from the specification**
- **Clients and designs:** a date and an order for each measurement set; a design library with every field, categories and several photos.
- **Costing:** your own rates, percentages and multipliers; each material's own markup; how each price is made up; a cost replaced with a note; costings kept.
- **Stock:** materials, batches (lot, place, usability, receipts) and suppliers open and can be changed; counting; prices side by side.
- **Quotations:** each version is kept as its own record, estimated completion, number of fittings, filled in from a design.
- **Orders:** measurements, design, deposit, who makes it, photos of the garment with the quality check, messages for the share sheet; overhead and own expenses in the actual cost.
- **Money:** dates, due dates, own payment methods, corrections that keep the history. Statements for a period, the journal, each account's ledger, money put in or taken out.
- **Growth:** a plan of posts; what is in stock, at cost.
- **Export:** every table as CSV, all of them in one .zip, or everything as JSON.
- Measurements and amounts can be typed as they are written: 35 4/8, 2½. "12,5" is refused, because it could mean 12.5 (it was read as 125).

**Approved devices**
- Notes and **Approved devices** are two parts of one sheet, also in About. Each device has a row and a page of its own, with its actions in order: way in, Studio role and safety code, remove.
- To add a device: scan its code, and only then **Approve** shows, with whose it is and its safety code.

**Fixed**
- The client's PDF printed "Peña" as "Pe?a". Names and words are printed as you type them, in every PDF. If a letter cannot be printed, the app says which.
- In the PDF, a long e-mail address ran into the dates, and the total could stand alone on the second page.
- Designer › Styles: the drawings of many styles stayed empty the first time, until you tapped something.
- Find › Devices in the Studio did nothing on a phone whose Studio is not shared. It now offers to share it.
- On the iPhone, a tap right after typing could be lost, and a screen that was drawn again could jump to its top.
- A message no longer blocks the buttons under it, and shows over an open sheet.
- The 3D view, face matching, the styles and the Studio are tried again after a load that failed. Before, they could stay unavailable until the app was closed.
- About said that nothing is uploaded, also for a Studio that is shared. It now says what goes where.
- Text that was cut off or too pale, uneven cards, and titles out of line on the iPad: 15 findings in all (`_bmad-output/ui-audit-1-55.md`).

**For developers**
- `npm run audit:ui` opens every screen in eight ways and measures it. A page that is not in the audit is a finding.
- minimatch and glob updated: three advisories of 30 December.

## 1.54.1 (1 Jan 2027)
Faults in 1.54.0, most of them on the iPhone only (story 11.3). The browser tests had run in Chrome's engine only. They now run in Safari's too, and a version is published only when both pass.

**Orders can be paid**
- Fixed: an order could stay "partial · ₱0.00 left" for good. A price from the costing kept a fraction of a centavo, so paying the amount shown did not settle it. What is agreed, paid, billed or entered in the books is now whole centavos. Older orders and bills become right by themselves.
- **Receive payment** is on each line of who owes what (Money) and on the order (Orders › Details). The balance, today's date and the method used last are filled in, so one tap records it. When an order becomes Delivered with money owed, the app says how much and opens it.
- Fixed: an order at ₱0 stopped the Money tab from opening.
- Fixed: on an iPhone, long lines in the Studio ran off the side of the screen, with amounts and buttons on them.

**The Studio on the iPhone**
- Fixed: closing the app lost the phone's Studio key, because Safari does not keep that kind of key ([WebKit bug 328001](https://bugs.webkit.org/show_bug.cgi?id=328001)). At each start the owner's iPhone made a new one and asked itself to join: no sync, no roles, no safety code. A render on its way was lost the same way. Both are now kept in a form that Safari keeps.
- An owner's iPhone in that state is the owner again by itself: open the Studio or Approved devices once. Everything on it goes to GitHub again.
- Fixed: a backup restored on a new iPhone could not make it the Studio's owner. **Save a new backup:** the ones saved on an iPhone in that state bring the records back, but not the owner.
- Fixed: a second person on the owner's phone saw what the owner sees until they were given a role. Now they see what a seamstress sees.
- Fixed: a person who set up the app lock, or restored access, after the Studio was first opened could become a seamstress in their own Studio.

**Approved devices**
- The page of every device shows its **Studio role** and its **safety code**, and says what each is for. Where you cannot change the role, it says why and what to do. Studio › Today shows this device's own code.
- The Dressmaker's clients are in every list of the Studio, whichever tab you open first.

**Updates**
- Fixed: after an update, Safari could go on with the old version's program until the app was closed, or show an error page when it had no connection at that moment. The update from 1.54.0 to this version already starts right.
- **Check for updates** no longer waits for ever when the browser does not answer.

## 1.54.0 (27 Dec)
**Updates come by themselves** (story 10.14)
- A new version downloads in the background and starts at a moment that loses nothing: just after opening, on the lock screen, after a minute away, or after ten minutes untouched. It never starts over a half-typed form, open notes, or something being published, synced or downloaded. This is on by default (About › Updates › Update automatically).
- The app checks every file it stores against the version it belongs to. A version is installed whole or not at all, and an update downloads only the files that changed.
- Fixed: the app opened within 10 minutes of a release could keep old files under the new version's name. With automatic updating off, it restarted without asking the second time you came back. An update could delete other sites' stored files. The first start without internet failed. The geometry check gave up for good when its libraries could not load once.
- The large downloads for offline use (about 115 MB) have their own switch, **Keep everything downloaded**, off unless you switch it on: an iPhone does not tell a web app whether it is on Wi-Fi.

**Approved devices and the Studio on several devices** (story 11.1)
- Set each device's **Studio role** on the Approved devices page, also before that device has opened the Studio.
- **Scan the QR code** of a registration request, or choose a photo of it. The codes are drawn larger: before, no phone could read them.
- The shared GitHub token works everywhere once you have unlocked the app. You no longer need to open the class notes first.
- The Studio's list of devices is signed by its owner, so nobody else who has the token can give out roles. It syncs by itself while it is open.
- The Dressmaker's and the Studio's clients are one list on every device, with every dated measurement set kept.
- Several cases of lost or stuck work are fixed: a change saved just before closing, a payment recorded while a money role was taken back, two devices that used the same cloth or the same number offline, and a device whose files were lost.
- A Studio backup makes a new phone the owner again. New backup files use Argon2id; older files still open.

**The Studio render finishes** (story 10.15)
- A render takes about 20 minutes. Before, a full-size one needed about two hours and GitHub stopped it after one.
- The sheet shows the minutes, says why a job stopped, and **Try again** sends the same photos again.
- **Set up the studio…** saves the key's secret in GitHub by itself: nothing to copy. It asks before it replaces a key, and other phones accept a new key with a short code.
- The last render stays on your phone, encrypted, until you delete it. Before, it was lost when the sheet closed.
- **The person has eyes:** the 3D view and the render drew skin over the eyeballs and a black shell over the iris. Skin and hair no longer shine like plastic in the render.

**Also fixed**
- A double tap on a button in the Studio could record a payment twice.
- In older browsers, a part of the app that failed to load once (for example the geometry check, offline) did not load later either, until the app was opened again.
- Dates follow your own day: before 8:00 in the Philippines, records were dated the day before.
- "Draft the pattern from the client's measurements" now also changes the client already on screen.
- About and Class notes open from the Studio layout.
- The lock screen shows at once when the app starts, but its buttons need a moment. A tap in that moment did nothing; now the buttons are dimmed until they work.

## 1.53.1 (27 Dec)
- **The 3D view opens as fast as before:** the children's bodies are now in their own file (`assets/avatar-kids.bin`, 484 KB), loaded only when a Kids style is shown. `assets/avatar.bin` is back to its reviewed bytes. The 3D view had gone over its performance budget in CI, which held deploys at 1.50.0.

## 1.53.0 (27 Dec)
- **One list of clients:** the Dressmaker's clients and the Studio's clients are the same people.
  - A client added in either place shows in both, and the name follows the Dressmaker profile.
  - When a profile's bust, waist or hip changes, it is kept in the Studio as a new dated measurement set; the earlier sets stay.
  - "Draft the pattern" opens the client's own profile.
- **Code review fixes** (`_bmad-output/code-review-1-52-0.md`):
  - render progress no longer shows an earlier render's run;
  - stepping down from owner applies at once;
  - roles are read fresh before a change.
- **Walkthrough video (portrait):** new chapters for the newer styles and the TDR Studio (`store/video/walkthrough-1080x1920.mp4`). The recorder no longer reads the real users file.

## 1.52.0 (27 Dec)
- **Studio roles on a shared phone:** Today › People on this phone. The owner sets each app user's role, and the only owner can't step down. Each person who signs in opens the Studio with their own role. Before, the Studio kept the first person's role until the app reloaded.

## 1.51.0 (27 Dec)
- **Class notes: pages for the newer styles.** The book adds a chapter per new family (Pants, Bustier, Stretch, Kids), with a page per style. Each page lists the app's own drafting steps, and app variations are marked as not from the notes. They are made in the app from its own drafting, so nothing private is sealed or committed.
- **Studio render progress:** while the sheet is open it shows the GitHub job's step ("Step 3 of 4: Render"), waiting, failed or finishing, and checks again every 20 seconds. This needs the token to read Actions; without that, the usual time is shown.
- **Sample quotations:** `docs/studio/sample-quotation.pdf` and `sample-quotation-with-photo.pdf` (made-up client).

## 1.50.2 (27 Dec)
- **Studio render uses the shared GitHub token too:** the same token as Publishing, your own or the one shared in the users file (after the class notes are opened once this session).

## 1.50.1 (27 Dec)
- **Studio sync uses the shared GitHub token** after the class notes have been opened once this session. Before, it found the token only while the notes were open.
- **BMAD review fixes** (`_bmad-output/review-1-50-0.md`):
  - an order's price is kept in the money scope, so it is never on a device without money access;
  - changes made during a sync are kept;
  - two saves at once no longer drop a change;
  - taking a device out renews both keys;
  - a backup from another Studio is refused on a device that has joined, and restored records are synced;
  - a duplicate quotation number made offline is renumbered while still a draft;
  - photos are kept once, not in every version;
  - CSV cells can't run as formulas;
  - drafting takes each measurement from the newest set that has it;
  - an order keeps a stage that left the list;
  - joining retries once when two devices write at the same moment.

## 1.50.0 (27 Dec)
- **TDR Studio, the rest of the build:**
  - quotations in the owner's Appendix A layout, edited before sending, kept as versions with their status, with a photo or sketch; Print, Email, Share; an approved one becomes the order;
  - sync between devices, with joining by role, and an encrypted backup;
  - stock moves and suppliers; fittings, QC and actual costing;
  - designs and client history;
  - reports, CSV exports, campaigns and inquiries. See docs/studio/README.md.
- **Kids styles on a child's body:** in 3D, a Kids style is shown on a girl (or a boy) of its size's age: toddler (2, 86 cm), children (7, 122 cm), junior (12, 151 cm). They are made by `scripts/avatar-age.py` from the same Anny model as the adult bodies, with the same mesh, so matched faces and hair still fit. The Body switch reads Girl and Boy.
- **TDR Studio, spec gaps closed:**
  - production stages the owner can change;
  - order delivery date, design references and construction notes;
  - "Draft the pattern from the client's measurements" opens Measure with them;
  - fitting photos and the next appointment;
  - the QC checklist from the spec;
  - supplier bills and payments (payables; a purchase can be on account);
  - reports: expenses by category, inventory value, profitability by garment type.
- **Version:** the Studio, sync and child-body work had shipped under 1.49.0; this version makes installed apps see the update.

## 1.49.0 and native 1.9.0 (26 Dec)
- **TDR Studio, first slice** (story 11.0; in the web app only): a third layout, **Studio**, with Today, Clients, Costing, Orders and Money.
  - Clients with dated measurement sets (in or cm, custom fields; earlier sets kept).
  - Materials with their purchase batches.
  - The garment costing compares the three pricing methods side by side (cost-plus, 2.5× and 3× labor), exact to the centavo. It reproduces the specification's tests: chiffon ₱312.50; labor 34 h, ₱8,550; ₱19,001.25, ₱27,171.00 and ₱31,446.00.
  - A quotation PDF for the client, with no internal costs, rates or profit.
  - Orders through the 13 production stages.
  - Payments (cash, bank, GCash, Maya), receivables, expenses, and the income statement, balance sheet and cash flow from a double-entry journal, with the Philippine-accountant and BIR notes.
  - Everything is encrypted on the device, and the finance key is withheld from roles without finance access.
  - Not built yet: sync between devices on the screens, the Studio's backup and export, the other Phase 1–4 screens, and the owner assigning roles in the app.
- **Approved devices, decluttered:** each device is one row (name, one summary line); tap it for its actions. Approve this device shows Name and the button, with the rest under More options.
- **New pattern families from the class notes** (story 10.8), drafted from the client's measurements, in the web and iPhone apps (the iPhone's equal to the web's, tested):
  - **Pants:** pleated pants, jeans (stretch), bootleg and low-waist jeans, and the jumpsuit (the basic bodice to 2 below the waist on the pleated pants, 2 shorter), with the pocket bag, pocket facing, fly and belt-loop marks. New measurements: riser, waist to knee and to hem, knee and hem, 1st hip level.
  - **Stretch:** the bias bodice block (exact measurements, no allowance for movement), the fitted sleeve, the one-piece swimsuit (full, cheeky and Brazilian backs) and the butterfly (Filipiniana) sleeve.
  - **Bustier:** contour fit on Style 4, and with cup (upper and lower cup pieces).
  - **Kids** (in centimetres): the skirt block for toddlers, children and junior girls, graded one size up, with gathered, prairie, circle and bubble skirts; the junior girls' bodice block with the loose and jacket enlargements; the pants block (Size 2); the sleeve block for all sizes.
  - **Necklines and sleeves not from the class notes:** scoop, V, square, sweetheart, boat and keyhole necklines; cap, puff, bishop, bell and flutter sleeves. Each is labelled "Not from class notes" until the notes for them arrive.
  - Every new style passes the geometry checks at three sizes, with and without allowances, and exports (DXF, CAD pieces). Each drapes in the web 3D view: pants as two legs from the waist, the bustier strapless from its hem, the swimsuit from the shoulders, the bubble skirt with its lining as a second layer. Inner pieces (pocket bag, fly, cups) are not draped.
- **Expression-aware face match:** a smiling or open-mouthed photo's expression is fitted with the 52 face controls, apart from the face's shape. The smile no longer folds the lips (flipped triangles) or pushes the teeth through. A neutral photo keeps a neutral face. The expression is kept, sealed, with the face.
- **Photo view:** 3D › Photo shows the face as in the photo: its expression, its own colours and light (unlit), and a long lens. On iPhone, the expression menu's "As in the photo".
- **Hairstyle:** a guess under 50% sure is no longer applied; the match says to pick yours in Customize.
- **iPhone 3D face:** the eyes are no longer black, the teeth no longer show through the lips on a scanned face, and the hair and lashes are no longer broken up.
- **Downloads and updates:** About › Downloads › **Download and update automatically** installs new versions by itself (it restarts into one when you return with nothing open, then says so) and keeps the offline copy whole, but not on a metered or 2G connection. "A new version is ready" now appears only for a real new version. Downloads fetch 6 files at a time.
- The style family rows scroll sideways (ten families now).
- **Studio render** (opt-in, story 10.7): 3D › Customize › Studio render. Send 3 to 22 photos of your face and get back a photo-real render (Blender Cycles): front, three-quarter and side stills and a turn. It is made by this app's own GitHub repository (Actions), not by anyone else's server. The photos go sealed to the repository's studio key; the render comes back sealed to a key that never leaves the phone. Both are deleted from GitHub when done. Set up once: Studio › Set up the studio, then paste the secret it shows as the repository's `STUDIO_KEY`.

## 1.48.0 and native 1.8.0 (26 Dec)
- **Every hairstyle:** 65 hairstyles, for both bodies (it was 9). They come from the MakeHuman community asset packs: 35 CC0, and 30 CC-BY 4.0 credited in the app and in `assets/avatar.LICENSE`. The hair has a stretched highlight along the strands. Five styles were left out because their textures are damaged in the packs.
- **Every face change:** Customize › **Face shape** has all 81 of the person's face changes as sliders (it was 30): eye corners, eye bags and folds, nostrils, septum, lip volume and Cupid's bow, philtrum, cheekbones, jaw drop, chin cleft and more.
- **Teeth and tongue** behind the lips. They follow the jaw, so the mouth opens onto them.
- Made by `scripts/avatar-extra.py` with the existing avatar build. `avatar.bin` is unchanged, so matched faces are kept.

## 1.47.0 and native 1.7.0 (26 Dec)
- **Face controls made in Blender:** the 3D person's face has the 52 ARKit face shapes (blink, smile, jaw, brows, cheeks and more).
  - They are made in Blender by `scripts/arkit-shapes.py`, with Hook modifiers applied as shape keys.
  - They are played on the GPU (three.js morph targets) on the web, and on the CPU natively.
- **Expressions:** Neutral, Smile, Laugh, Surprised, Frown, Angry, Wink and Pout. They are the same in the web and iPhone apps.
- **Face controls:** a slider for each of the 52 shapes, grouped as eyes, brows, jaw, mouth, and cheeks and nose. The web app keeps them with the profile. Reset the face puts them back.
- **Copy my face live:**
  - on the web, the front camera, read by MediaPipe on this device;
  - on iPhone, the Face ID camera's own ARKit face tracking.
  - No frame is kept or sent.

## 1.46.0 and native 1.6.0 (26 Dec)
- **Signed, private requests:**
  - a new device's request is signed (any change is refused) and lasts 7 days;
  - its name, owner and place are sealed so only approved devices can read them;
  - the approving device shows them once the notes are unlocked.
- **Renew instead of starting again:** an expired request is renewed with the same key: "Renew this device's request" on the web, and automatically in the iPhone app.
- **Lighthouse 100 everywhere:** Performance, Accessibility, Best Practices and SEO are all 100, on mobile and desktop.

## 1.45.0 (26 Dec)
- **Approve with a QR code:** a new device's registration shows a QR code and an approve link. Scan it, or open the link, on a device that is already approved: the request is filled in there, with who it is from. Unlock the notes, tap Approve the device, then Publish.
- **Safety code and expiry for requests:** a request shows a 6-digit safety code, and the approving device shows the code worked out from what it received. Approve only when they match. Requests can be approved for 7 days, in the web app and in the native app.
- **New devices skip the authenticator code by default:** "Also need the authenticator code" starts off. Approved devices keep their setting.
- **The lock screen first:** the page draws the lock screen itself, so nothing of the app shows before it.
- **Scores:**
  - Lighthouse Best Practices, Accessibility and SEO are 100, in both mobile and desktop modes.
  - Performance is 100 on desktop and 98 on mobile.
  - The page can be zoomed.
  - The geometry kernels load only when they are used.
  - Checked in CI with `scripts/lighthouse.mjs`.

## Native 1.5.1 (26 Dec)
- **The Face ID scan works:**
  - it asks for the camera first and starts once its screen shows;
  - it says what is wrong (camera off, interrupted, too dark), with Try again;
  - an arrow shows which way to turn.
- **Your scanned face shape on the head:** the scan now moves the head up to 12 mm (it was 4 mm).
- **App lock:**
  - the app opens on its lock screen (Face ID or the iPhone's passcode);
  - the app switcher shows a cover;
  - it locks again when you come back from the Home Screen;
  - Measure › App lock › Lock after: Immediately (default), 1 minute or 5 minutes.
- **Pattern as on the web:**
  - a white sheet with a 1" grid, back pieces blue and front pieces red;
  - the legend, the zoom bar (− / % / + / Fit / Full screen), and the Labels and Grid switches;
  - the PDF and PNG use the same colours and grid.

## Native 1.5.0 (25 Dec)
- **A finer face from the scan:** the head is four times denser, and its front follows your scanned face's own surface between the face points.
- **Skin lit as skin:** the skin has its own material, with a soft sheen and a little warm light coming back out of it.
- **Your hair and eyes:** the hairstyle's texture takes your hair's colours from the photo, keeping its strands, and the irises take your eyes' colours.
- They are sealed on the phone with your face and removed by Delete face.
- **Same branding as the web app:** the app icon from the web's logo, the web's blue as the accent colour (light and dark), and the brand card (logo, name, tagline) on Measure, in native SwiftUI with an asset catalog.
- **Expressions:** show the person Neutral, smiling, surprised or frowning (3D › Expression).

## Native 1.4.0 (23 Dec)
- **Scan with the Face ID camera:** on an iPhone with Face ID, Match my face can scan your face. You look at the camera, then turn your head slowly to each side.
  - The face's depth is measured, not guessed, so the 1:1 face also matches your profile (nose, brow, chin). The check adds "Profile on the 3D face's (1:1)".
  - The face is taken from three sides and its light evened out.
  - The frames stay on the iPhone and are let go once matched.
- **A sharper face:** the face from a photo is laid on its own 2048-pixel texture, from the photo at up to 2048 pixels.
- **Face sliders:** Customize › Face sets each of the 30 face changes (head, eyes, brows, nose, mouth, chin), as in Create-a-Sim, with Reset.

## Native 1.3.0 (23 Dec)
- **Match my face in the native app, 1:1 as on the web:** a new **3D** tab shows the person shaped to your measurements (head and shoulders, for now), with Front, Side, Back and Face, drag to turn and pinch to zoom. **Customize** sets the body, the hairstyle and the colours of skin, hair and eyes (with alpha). **Match my face** takes a photo from the library or the camera and gives the web's result for the same photo:
  - the same 478 face points (MediaPipe's own model, the web's file);
  - the same fit and checker numbers;
  - the head warped so every face point lands where the photo has it;
  - the same face geometry check;
  - the face from the photo laid on the person.

  CI checks this against the web on a face rendered from the avatar.
- **The photo stays on the iPhone:** it is read there and let go when the sheet closes. If you choose **Wear my face**, the face and its shape are kept encrypted under a key only this iPhone's Secure Enclave can make, never in backups; **Delete face** removes them.
- **Steps** and **Pattern** are now one **Draft** tab, as on the web.

## 1.44.0 (23 Dec)
- **The authenticator code on the lock screen:** when this device's way in needs the authenticator code, the lock screen asks for it above Unlock with Face ID, and checks it right after Face ID. The class notes then open without asking again.

## Native 1.2.0 (23 Dec)
- **Every style in the native app:** Measure › Style picks a block or any style of the web app (skirts, bodices, the blazer, sleeves and collars). It is drafted on the iPhone with the same results as the web: every style is checked against the web engine at two sizes, with and without seam allowance. Its own measurements, its steps, its pieces on Pattern, and its PDF, PNG and DXF-AAMA work as on the web.
- If Face ID changes on the iPhone, the Notes tab says to register the app again.

## 1.43.0 (23 Dec)
- **One token for every approved device:** About › Publishing now takes a classic token (`ghp_…`) too, with a warning that it reaches all your repositories. With **Share with every approved device** (on by default), the token goes into the users file, encrypted with the notes' key, and every device that opens the notes publishes its changes with it. **Stop sharing the token** takes it out.
- **Face ID restores a browser after its data is cleared:** Safari clears a site's data after 7 days without a visit, which gave the browser a new device ID and showed Register this device. Each Face ID unlock now adds a restore copy to the device's approval and publishes it. On a cleared browser, **Restore this device with Face ID** moves its approval to the new device ID and publishes the move. A PIN is asked only if the approval has one.
- Match my face loads when first used, so the app starts lighter.

## 1.42.0 (22 Dec) and native 1.1.0
- **The class notes in the native iPhone app:** with no Apple Team ID, the app makes its own key, which only Face ID on that iPhone can use. Its request code is approved on the web like any device (Class notes › Approve a registration); then its **Notes** tab opens the typed notes and photos with Face ID. The app keeps only the encrypted files, and closes the notes in the background.
- The web app accepts and lists the native app ("Face ID (the iOS app, on its iPhone)").

## 1.41.0 (22 Dec)
- **The tour:** a guided tour of each layout, offered once at the first start and in **About › Take the tour**. It shows one control at a time and waits for you to use it; **Show me** does it for you. It never changes your measurements or settings.
- **How to use:** About lists the tour's steps for both layouts as instructions.
- **The designer's home** (Styles) has the Class notes and About buttons too.

## 1.40.0 (22 Dec)
- **Dressmaker | Designer:** one switch, kept on the device. The designer's tabs are **Styles**, **3D**, **Spec** and **Export**; the dressmaker's stay Clients, Measure, Draft and Cut.
- **Styles:** a lookbook of each family, and up to three styles compared side by side with their pieces and fabric.
- **3D:** the style, its length and the fabric colour, seen on the person.
- **Spec:** the spec sheet. It holds the points of measure, the pieces and fabric, the materials and notions, and the sizes 2–18 graded from a base size. The grade rules are your own and can be edited; any size can be drafted again as its own profile; the sheet exports as a PDF with the pattern.

## 1.39.2 (22 Dec)
- **Publish from the app:** keep your own fine-grained GitHub token in **About › Publishing** (this repository only, Contents: Read and write, an expiry). Each change to the class notes' users file then publishes itself to the source and the live site, live in about a minute. **Publish now** retries when it cannot, and the download stays. The token is kept encrypted on the device, for you only; classic tokens are refused.
- **No lost updates:** a change made from an older users file is refused before anything is written (someone published first: open the notes again).
- **Deploy guard:** `scripts/deploy-pages.sh` stops when the local users file differs from origin's, so a deploy never puts back an older one.

## 1.39.1 (22 Dec)
- **The whole app locks on every device once devices are approved:** a device or browser that is not registered opens only on **Register this device** (the approved devices listed; tap your device to join it as its other app). It stays locked offline too. No "Class notes only" choice any more: every user locks the whole app. Story 10.8.
- **Restore after clearing website data:** an approval with a PIN keeps a restore copy; after a clear, **Restore this device (Face ID + PIN)** opens the app and binds it to the new device key, with no other device needed (kept on the device until the users file is published).
- **Approving again updates:** a device approved again, or asking again (a new passkey, or its data cleared), updates its own entry instead of adding another; an older entry of the same passkey with no device ID is bound by its new request.
- **Unique names:** devices, keys and tags keep unique names (any case); another app on a device is named after it with its place ("RV (Browser)").
- **Older passkeys:** passkeys no device uses any more are listed as retired in the users file and refused for a new approval; **About › Remove them from Passwords** removes them after you confirm (WebAuthn Signal API, iOS 26), never one an app lock on this device still uses, and never by itself.
- **Microsoft Authenticator:** the in-app authenticator code is back, with the same secret as before (your existing "Class notes (app)" entry works again), optional for every way in: Face ID alone still opens; Face ID (or the passphrase) with a code is accepted and checked.
- Published users file: Safari renamed "RV (Browser)", the authenticator code restored, four older passkeys retired.

## 1.39.0 (22 Dec)
- **The dressmaker's layout:** the tabs are now **Clients**, **Measure**, **Draft** and **Cut** (your pick of "one switch, two layouts"; the Designer layout and the switch come next). Draft is the steps with **See the pattern** and the pattern one tap away; Cut holds the cutting list, the fabric and the exports. Story 10.7.
- **Clients:** every profile as a client, the next fitting first ("in 4 days", "today", "last fitting"), with bust, waist and hip; a fitting date and notes each, kept with the profile.
- **Cut:** the cutting list (piece, how many, on the fold, size), the pieces laid on 45", 54" or 60" fabric folded selvage to selvage, and how much to buy in yards and metres (plus 10%, to 1/8 yard).
- **Cutting-table mode:** one step at a time in large type with the pattern at that step, Back, Drafted and Next (← →), the screen kept awake.
- **Fixed:** a skirt's and a style's step checkmarks were lost when the app was closed; they are kept now. A waist band's straight grain runs along its length (also in the DXF-AAMA export).

## 1.38.0 (22 Dec)
- **Match my face, higher quality (optional):** the match on the phone is made from the front, so the profile (nose, brow, chin) was estimated. Now **Improve the profile on the free server…** sends the photo to a free public research server (Pixel3DMM on Hugging Face), which makes a 3D face; the app lines it up with the photo on the eyes and gives the 1:1 shape the depth of each of the 468 face points, checked (Profile on the 3D face's). Only when you tap and confirm, each time; the photo goes re-encoded, without its location or other details. The free server needs a free Hugging Face account token, kept on the phone only if you choose. If the server's free allowance is used up or it is busy, it says so and the match made on the phone stays. Story 10.6; constitution 1.3.0 (VI).
- The 1:1 face shape now keeps a depth too (older shapes open as before).
- Smaller app shell: the QR code, the cloth simulation and its worker load when first used (in the Class notes and 3D person downloads).

## 1.37.0 (22 Dec)
- **The comic tells a story:** Mika, Tala's new student, has four weeks before the class showcase. Each chapter opens and closes with a short scene (from the first bodice block and the waist band that would not close, to princess lines, the mermaid skirt, Tala's blazer, the sleeve that would not fit and the collar the night before), and Mika reacts as the steps go; the steps keep the notes' own numbers. Story 10.5.
- **Animated:** the panels come in one by one; Tala and Mika breathe and blink; the one speaking moves its mouth and arms and stays in view; each chapter has its own scene behind the panels (atelier, cutting table, fitting room, night, showcase). Still with Reduce Motion.
- The new lines are voiced in the same two voices; the earlier clips are kept, so the comic grew by 0.6 MB (Comic download 17.2 MB).

## 1.36.1 (22 Dec)
- **Register from the lock screen:** the lock screen has **New device? Register it** (name, owner, Use my existing passkey, This is). Tapping another device's tile opens it with **Another app on <device>** chosen, so the Home Screen app (or Safari) can ask to join that device as its other place. Copy the request and send it to an approved device.

## 1.36.0 (22 Dec)
- **Automatic backups, no passphrase:** while the app is unlocked with Face ID, a backup is made a little after each change and the last 10 are kept on this device (encrypted). About › **Automatic backups** lists them with **Restore**, and **Save the latest to Files** puts one in Files or iCloud Drive. Story 10.4.
- **Notes order:** the typed notes' "Added by the app" chapter is now the last chapter of the book, after the styles (the voice and comic follow it).
- **Backups that open with Face ID:** **Back up my profiles** with no passphrase makes a backup sealed with your Face ID passkey's secret: it opens on any device that has your passkey (iCloud Keychain), so it restores on a new phone. Passphrase backups still work.

## 1.35.0 (22 Dec)
- **The whole app locks on approved devices:** once a device's approval is published, the app starts on **Who's sewing?** with a tile for each person on this device and for every approved device in the notes, also the ones that cannot open here (their tile says "<Name>'s Face ID works only on <Name>'s device."). This device's tile opens with its own Face ID alone: no passphrase needed. The data is sealed in the lock and the plain copy removed; About cannot turn an approved device's lock off. Story 10.1.
- **Your existing passkey:** Approve this device and New device? Register it use the passkey you already have for the app (**Use my existing passkey**, on by default and remembered). When none is chosen, the switch goes off and one more tap makes a new one. One passkey can now serve several devices, each still bound by its own device ID.
- **Safari and the Home Screen app as one device:** they keep separate storage (and device keys), so each still needs its approval, but **This is: Another app on <device>** joins them: the approved list shows one device with its places, and Who's sewing shows one tile.
- A device approved by request can lock the app with Face ID alone too; a user whose lock has only a passphrase gains Face ID in the same approval.
- Fix: an older approval with no device ID no longer counts as "this device" at startup.

## 1.34.0 (22 Dec)
- **Notes in separate files:** the sealed notes are now a small `users.enc.json` (the ways in: passphrase, devices, NFC tag) and one file per part: the notes (typed notes and photos), the book's voice and the comic, each under its own key derived from the same master key. Approving a device changes only the small users file (about 1 KB instead of 32 MB). The book's voice and the comic download only when first used. Older single-file notes still open. Story 10.2.
- **About › Downloads:** each part can be downloaded for offline or removed on its own (Class notes, Book voice, Comic, Styles, 3D person, Match my face, Full CAD check), with its size and whether it is stored; plus Download everything and Remove all downloads. Downloaded notes, voices and the 3D person are kept across app updates, and downloaded code is refreshed with each update. Story 10.3.
- **The missing class-note photos:** the 28 photos of the style, blazer, sleeve and collar notes (sent on 20 Dec) are now in the sealed notes, compressed like the others.
- **Notes organised by topic:** a contents list at the top, the typed notes, then the photos grouped under nine topics in course order (basic bodice block, darts, basic skirt block, skirt styles, circle skirts, bodice styles, blazer, sleeves, collars), each photo titled.

## 1.33.1 (22 Dec)
- **Faster start:** the style drafting code (every family beyond the picker's list), the comic and the 3D style drape now load the first time they are used, so the app's own download is back under its 320 KB budget. "Download everything for offline" still stores them, so they work offline. Story 9.5.
- **No duplicate above the styles:** the Bodice | Skirt switch is gone from Measure; the Style row (and its picker's Bodice/Skirt/Blazer/Sleeve/Collar tabs) chooses the garment. Story 10.0.
- The notes file budget in the download-size test is 34 MB (Opus voices).

## 1.33.0 (21 Dec)
- "PIN optional" on an approval without a device ID now asks you to update it to this device's ID first, so it never adds a way in that works on other devices.
- **This device's ID:** About › This device shows the device ID (public: it names the device an approval is bound to, it unlocks nothing) with Copy; Approved devices marks "(this device)".
- **PIN and options for devices registered by request:** the registration form has PIN, "PIN optional" and "Face ID opens the whole app". The options stay on the requesting device, sealed with its Face ID secret, and are applied the first time the approval opens there: the entry becomes bound to that device's ID (`dev`, key wrapped with the device key joined in), the request wrap is removed, and the change waits to be published. Edit can then set, change or remove its PIN.
- **Update to this device's ID:** older approvals with no device ID (by request or direct, before 1.24.0) keep working; on their own device, Update to this device's ID (list and Edit) re-wraps the key bound to that device (a PIN is typed again). The button is shown on every device; elsewhere it says "This can only be done on <name>'s device." and changes nothing. No entry is ever re-wrapped without a device binding. Story 9.4, OpenSpec change add-device-id-binding.
- **Fix: voices on iPhone:** the book and comic no longer ask `canPlayType` first (iOS Safari answers "" for Opus in MP4 yet plays it); "This device can't play the voice" shows only when playing reports an unsupported format.

## 1.32.0 (21 Dec)
- **Every style in 3D:** the 3D view drapes the chosen style from its own pieces, not the block. Each piece's outline is split where its edge kind changes and sewn by kind: side and panel seams to the next piece round the body (CB to CF), the centre back, a fold or a CF seam to the piece's other half, shoulders back to front, darts leg to leg; cut-2 pieces are mirrored, fold pieces opened about the fold, cut-4 and cut-8 pieces repeated round the body.
- Skirts (circle, pleated, gored, culottes) hang from the waist; a yoke skirt is sewn to its yoke, a flounce to the hem above it, godets into their seams, a lining as a second layer. Bodices and blazers hang from the shoulders (a blazer buttoned at CF, a shawl collar sewn to the back neck). Sleeves are set into the basic bodice's armholes, collars sewn to the neckline.
- Each style is checked as it drapes (no NaN, sewn seams closed within 1 cm, the cloth outside the body); a style that cannot be shown says "This style can't be shown in 3D yet" with the reason and keeps the view. Draping stays in the worker; a large garment is meshed coarser so it takes about the time of a block. Story 8.6, OpenSpec change add-styles-3d.
- **Notes stay open behind the app lock:** a user who unlocked the app opens the class notes without being asked again for the rest of the session (asked once if the startup unlock cannot open them). The key is kept only in memory and dropped when the app locks again, on a user switch or when the lock is turned off. A user without an app lock is asked every time. Story 8.7, OpenSpec change add-notes-session-unlock.
- **Smaller voices:** the book and comic voices are Opus 16 kbps mono, speech-tuned, in MP4 (were AAC-LC 32 kbps); the notes file went from 58.8 MB to 32 MB, the offline download is about 92 MB. A device that cannot play Opus in MP4 says "This device can't play the voice (needs iOS 17 or later)." `scripts/notes-reencode.mjs` re-encodes the sealed voices without Piper (passphrase from the environment only). Story 8.8, OpenSpec change add-opus-voices.

## 1.31.0 (21 Dec)
- **Comic ebook:** the notes ebook has a **Book | Comic** choice (kept for the session). Comic shows each page as panels: the page's drafting animation first, then Tala (a pattern-maker) and a student talking it through in speech bubbles. One column in portrait, two in landscape. The characters are original flat SVG, three poses each.
- The dialogue comes from sealed `comic/<page>.json` items; without them, the student asks the page title and Tala reads the page sentence by sentence. **Play** reads the bubbles in order, each in its character's sealed voice (AAC-LC 32 kbps mono), highlighting the one speaking; a page without voice items says so.
- `scripts/notes-comic.mjs` writes the dialogue by rule from the notes text (no invented content), voices it with two Piper voices and seals it; `scripts/notes-add-pages.mjs` adds a typed-notes file (the newer class pages) to the sealed notes. Both read the passphrase only from the environment. Story 8.4, Spec Kit feature 007, OpenSpec change add-comic-ebook.

## 1.30.0 (20 Dec)
- **Bodice styles from the class notes:** style 2 (shoulder bust dart, opening ½ Bust ÷ 9, the armhole re-curved), style 3 (side bust dart 1 2/8 below the bust line), style 4 (princess from the shoulder: CF, SF, SB, CB) and style 5 (princess from the armhole), with the notes' allowances (neck 2/8, shoulder, armhole, side and panel 4/8, CB 6/8, hem 1 2/8).
- **Blazer:** the basic blazer block on its own table (+3 ease; FWL, BWL, neckline and bust distance + 4/8; bust point and shoulder length + 2/8; chest + 1), steps 1–13 and the construction notes (facing, lining, interfacing, length, shoulder pads), and the classic three-panel blazer. Size 8: FNW 3, FNH 2 5/8, FSL 1 1/8, BNW 3 2/8, BNH 1 5/8, BSL 4, USL 7, BSS 8 6/8, FSS 9.
- **Sleeves:** the basic sleeve block (loose ¾ or fitted 7/10 of the armhole; AAHD 5/6 of the armhole depth; crowns, cuff, notches), the basic blazer sleeve and the tailored two-piece sleeve, measured on the drafted bodice or blazer.
- **Collars:** neckline adjustment and collar raise (½ neck ÷ 15), stand, fall, trubenized, sports, shawl and tailored notch collars.
- The picker has five families: Bodice, Skirt, Blazer, Sleeve and Collar. Steps, pattern, exports (PNG, PDF, DXF-AAMA) and the geometry checks cover every piece; gaps in the notes are marked standard practice. The 3D view shows the bodice block for these families. Story 8.3, Spec Kit feature 006, OpenSpec change add-bodice-blazer-sleeves-collars.

## 1.29.0 (20 Dec)
- **1:1 face:** after the 30-target fit, the head is warped (a smooth harmonic field on the mesh through the 468 face points, front view, depth kept; nothing over 3 cm from the face moves) so every face point lands exactly where the photo has it; the photo is baked on that shape, and the 3D view, the drape and the pixel checker use it. The checker shows the worst error in mm.
- **Face geometry check:** face points on the photo's (1:1 under 0.5% of the eye distance), no flipped triangles, the face outline does not cross itself, a smooth warp, the neck and the rest of the head unchanged; each ✓ or ✗.
- **Kept encrypted on this phone only:** the warp offsets are stored with the face texture, AES-GCM under this device's key; Delete face removes both.
- **Check for updates** (About): asks for the newest version on demand and says the result: the latest version, a newer one available, downloading it, or offline with the version saved on this device. Every result offers **Reload**, which works offline too (the app reloads from the device). Story 8.5, OpenSpec change add-check-updates.
- Honest limits: depth comes from one photo, so the profile is estimated; the light differs, so pixel likeness is never a literal 100%. Story 7.3, Spec Kit feature 005, OpenSpec change.

## 1.28.0 (20 Dec)
- **More skirt styles from the class notes:** ball (gores from the 1st hip level, 10" or your width), trumpet (1" spread at the 16" gore line), serpentina (4" or 6" gores from 16"), mermaid (the lower part fanned in 5 strips, the 16" line opened 1"), culottes (riser + 1" front, + 6/8 back; crotch ¼ Hip / 3 and / 2; inseam and crotch allowances 6/8), and the ¼, ½, full and double circle skirts (radius by the notes' formulas, the fabric each takes).
- **Pleated skirts** (half and full, knife and box): fabric = waist × 2 or × 3, with fold lines and notches. The pleat layout is standard practice and says so.
- **Circle variations** (standard practice, marked): peplum, mullet (high-low), handkerchief, swirl (bias cut-out), bubble, trumpet and mermaid with a knee cut-out.
- Floor-length styles ask for your floor length (40" to begin); the ball and serpentina ask for the gore width; culottes ask for the riser. All kept per profile and in share links.
- Fold lines export to DXF-AAMA layer 8 and notches to layer 4.

## 1.27.0 (20 Dec)
- **Style library:** Measure › **Style** opens a picker: Bodice and Skirt, a search box, and a card for each style with a drawing of it drafted from your measurements and where it comes from.
- **Skirt styles from the class notes:** skirt with 1 front dart (remove the second front dart), semi, medium and full A-line, pencil, yoke, panel (CF, SF, SB, CB), godet (¼-circle godets from 8 4/8 below the waist) and wrap (skirts A and B). Each starts from the basic skirt: the block's steps first, then the style's, with the notes' sewing allowances for each edge (none on a fold) and the cut counts. Steps, pattern, exports (PNG, PDF, DXF-AAMA), geometry checks and the Full CAD check cover every piece. The 3D view shows the block for now and says so.
- Kept per profile and in share links.
- Pattern labels: a third ring of places for crowded corners.
- Specs: epic 8 (stories 8.1–8.4), Spec Kit feature 003, OpenSpec change.

## 1.26.0 (20 Dec)
- **Your face from the photo, pixel for pixel:** after Match my face, the 3D person wears the face from your photo. The fitted 3D face is laid on the photo and every point of its texture takes the photo's colour there, feathered into the skin and colour-matched; the eyes and the inside of the mouth stay the model's.
- **Pixel checker:** the checker also renders the 3D face, finds its points again and reports its **pixel likeness** to the photo (SSIM).
- **Hairstyle match:** the hair is found on the phone (MediaPipe hair segmenter, 0.8 MB); its length, width, fringe and amount pick the nearest of the nine hairstyles, with how sure it is, and its colour. Change it in Customize.
- **Kept encrypted on this phone only:** the face texture is encrypted (AES-GCM) under this device's own key in this device's storage; never synced, backed up, exported or uploaded. **Delete face** in Customize removes it; deleting the profile removes it too. The photo itself is still never kept.
- Everything is served by the site and loaded on first use: nothing to install. Constitution 1.2.0 (VI amended). Story 7.2, Spec Kit feature 002, OpenSpec change. About › Offline: about 69 MB.

## 1.25.0 (20 Dec)
- **A real-looking person in 3D:** a photo-based skin, eyes, eyebrows, eyelashes and hair (MakeHuman's CC0 assets on Anny's body). Female and male, both shaped to the measurements; the hair and the face follow every change.
- **Customize (like Sims):** body, nine hairstyles or none, and skin, hair, eye and fabric colours with a new colour picker in sRGB with alpha (square, hue, saturation, brightness and opacity sliders, `#RRGGBBAA` and `rgba()` fields, presets; keyboard and VoiceOver). A fabric with alpha shows see-through. Kept per profile. A **Face** view looks at the head.
- **Match my face:** choose a photo; MediaPipe finds the face on the phone, the person's face shape (30 face changes) is fitted to it, and the skin, hair and eye colours are taken from it. A **checker** shows how far off it was before and after (as a share of the distance between the eyes), by part, the head turn, the points over the photo, and a verdict: Good, Fair or Poor. **The photo never leaves the phone and is not kept.**
- **Specs:** BMAD story 7.1, Spec Kit feature `specs/001-realistic-avatar-face-match` and constitution 1.1.0 (VI: a face photo stays on the phone), OpenSpec change archived into the living specs. Code review: BMAD only.
- About › Offline stores the person and the face model too (about 69 MB in all).

## 1.24.0 (20 Dec)
- **One approval per device, with iCloud Keychain on.** Each new Face ID approval is bound to this device's own key: a WebCrypto key that cannot be read out, kept in this device's storage, never synced. Another iPhone, iPad or Mac on the same Apple ID gets the passkey through iCloud but cannot open the notes until it is approved itself. A device cannot be approved twice. Face ID offers only this device's own passkey. The list marks each approval: this device, one device, or synced (from before 1.24.0). Registration requests carry the device too.
- **No page zoom:** the app stays at the device's own scale (no pinch or double-tap zoom, no zoom when a field gets focus). The pattern and the 3D view keep their own pinch zoom.

## 1.23.0 (19 Dec)
- **3D view** (Pattern tab, View in 3D): a realistic body (Anny, Apache-2.0, on MakeHuman CC0 assets) shaped to your bust, waist, hip and back waist length (within 1/4"), with the bodice or the skirt sewn and draped on it, as CLO3D and Style3D do: pieces meshed with the darts cut out, mirrored halves, side seams, shoulders, centre back, darts and the waist band sewn, then settled with position-based dynamics against the body. Front, Side, Back, drag to turn, pinch to zoom, four fabric colours, seams on or off. Portrait and landscape. About 1 to 3 s.
- **App lock with Face ID and PIN only:** no passphrase needed. Without one, only a backup restores your profiles if Face ID is lost.
- **For CLO3D / Style3D (DXF-AAMA)** export: one block per piece (cut, sew, grain, fold lines; piece name and size), in inches.
- **Geometry check** under every pattern, with FreeSewing (exact curve lengths, edge crossings), JSTS (OGC validity, area) and Clipper2 (the seam allowance surrounds the piece and is no wider than set). Errors mean a piece cannot be cut; warnings are lengths to true (side seams, dart legs within 1/8").
- **Full CAD check** (Pattern tab): OpenCascade rebuilds every piece as an exact CAD face and ezdxf audits the DXF file, in a background worker. The first check downloads about 17 MB; then it works offline, and app updates keep it.
- **Class notes as an ebook:** Read as a book, with contents, pages, the app's drawing of each step animated, and a male voice reading every page (Read on turns the page). The voice is sealed in the notes file with the same key.
- **Smaller files:** the published site is minified and holds only the served files (store videos, docs and tests stay in the repository); icons optimised losslessly (2.0 MB to 1.2 MB); FreeSewing trimmed to the two classes used (176 KB to 51 KB); voice in AAC (the notes file 8.7 MB to 7.3 MB).
- **Download everything for offline** (About): the CAD engines and the notes file stored with progress, the space used shown, and persistent storage asked for.
- **Faster start:** the geometry libraries load with the first pattern, not at startup (first load 234 KB gzipped).
- **Tests:** integration tests (modules chained, real CAD engines), the whole browser suite on the published build, offline end to end (download everything, then the CAD check with no internet), and performance budgets (timings and sizes in Node; paint and response times on an emulated, slowed iPhone).
- **Process:** Spec Kit and OpenSpec next to BMAD; the `max` code review is no longer used (`low` only).

## 1.22.0 (15 Dec)
- **Backup and restore** (About, Backup): **Back up my profiles** saves one encrypted file (Argon2id + AES-256-GCM, your backup passphrase) with this device's profiles, measurements and settings, never the class notes. **Restore** opens it and either adds its profiles (names kept unique) or replaces yours (after a confirm). Do it before removing the app from the Home Screen.
- **Search the typed notes:** a search bar above the unlocked notes marks every match, shows "n of m", and Previous / Next (or Enter / Shift+Enter) jump between them, opening folded sections. Cleared on lock.
- **Lock after** (About): 1, 5 or 15 minutes in the background, or Never (still hidden from the app switcher, but not locked). Default 5.

## 1.21.0 (15 Dec)
- **Every setting editable:**
  - **Change the passphrase** for the notes (while unlocked; the old one stops working once published).
  - **Make a new recovery code** in strict mode (the old one stops working once published).
  - **Edit a user** (About): anyone's name; for yourself, a new passphrase and whether Face ID opens the app (on or off).
  - **Show the tag link again** for the NFC tag you opened the notes with, to write a new sticker.
- The "Not published yet" note now says what needs publishing: changes to the notes file work until you close the notes, and last (and reach other devices) only once published. Device settings (lock, users, profiles) never need it.
- Your vault 6 is published (RV approved again, PIN optional, dated).

## 1.20.0 (15 Dec)
- **Edit an approved device, security key or NFC tag.** **Edit** on each row of Approved devices opens a panel:
  - **Name** and **Owner**: saved straight away, no Face ID.
  - **PIN**: keep, set a new one (6 or more characters) or remove it. The notes key is wrapped again for that entry, so it needs that device's Face ID (or, for a tag, the notes opened with that tag). PIN optional stays as it was.
  - A registered device's PIN, the kind of entry and its key cannot be changed: remove it and approve again.
- In the file: `changeVault` gains `edit` (name, owner) and `rewrap` (new wrap, PIN fields).

## 1.19.0 (15 Dec)
- **Where Face ID asks, per device and per user.** Each user on a device chooses:
  - **Whole app:** opening the app from the Home Screen asks for Face ID (or their passphrase) before anything shows; their profiles are encrypted; the same Face ID also opens the class notes.
  - **Notes only:** the app opens at once for them (tap their name on the launch screen); their profiles stay unencrypted; Face ID is asked only in Class notes.
- In Class notes, **Face ID opens: Notes only · Whole app**. With Whole app and a fallback passphrase, **Approve this device** also locks the whole app for you in the same face check (the app lock's secret is never written to the notes file). On an approved device, **Lock the whole app** does it with one Face ID.
- **Launch screen like a streaming app's profile picker:** "Who is sewing?" with a big tile per user (coloured initial, name, a Locked badge for whole-app users). Tap yours: notes-only users go straight in; others then use Face ID or their passphrase.
- **Add the user** has **Face ID asks for: The whole app · Class notes only**; a notes-only user needs no passphrase.
- Turning the lock off in About with other users on the device makes you notes-only; the others keep their locks.
- **Walkthrough video** (`npm run walkthrough`): about 3 1/2 minutes in 10 chapters with captions and a WebVTT chapter file, portrait and landscape, male voice, demo data only.

## 1.18.0 (15 Dec)
- **Users on one device.** With the lock on, About lists the **Users on this device**. **Add the user** gives someone their own name, passphrase (and Face ID when the device is approved for the notes) and their own empty profiles, kept encrypted apart from everyone else's. The lock screen asks who you are first. **Switch user** goes back to it; **Remove** deletes another user's data on this device. Everyone shares the class notes. A lock from 1.17.0 becomes the first user, "Owner".
- **Register a device** (request and approve, no server). On a new device, Class notes, **New device? Register it**: name and owner, then Face ID. It makes its passkey and a key pair (the private key sealed by that passkey) and shows a request code to copy or share. On an approved device, **Approve a registration**: paste the code; the notes key is wrapped for that device alone (ECDH P-256 with an ephemeral key) and the entry records the owner and date. Publish the file as usual; the new device then opens the notes with Face ID.
- Approving a device can record its **owner**; every new entry records the date. The list shows both.
- **Store screenshots and videos** redone with the current app, with new screens and scenes for the class notes, devices and users (a made-up vault and made-up users only), and a male voiceover (Piper `en_US-ryan-high`).

## 1.17.0 (15 Dec)
- **Lock the app at startup** (About, This device). On a device where it is on, opening the app shows only a lock screen until Face ID (from a device approved for the notes) or the lock passphrase opens it.
  - The saved measurements and profiles on that device are kept encrypted (AES-256-GCM under a random key, wrapped by the passkey's second PRF secret and by Argon2id of the lock passphrase); nothing is saved in plain text while the lock is on.
  - One Face ID gives both secrets (WebAuthn PRF evaluates two inputs), so the class notes open without asking again, when that device needs nothing more (no required PIN or code).
  - In the background the whole app is veiled, and after 5 minutes it locks again. Turning the switch off puts the data back in plain storage.
- Your published vault: the authenticator code turned off.

## 1.16.1 (15 Dec)
- **Approved devices** scrolls sideways when a row (name, how it unlocks, Code switch, PIN and Remove buttons) is wider than the phone, instead of squeezing or wrapping it.

## 1.16.0 (15 Dec)
- **PIN optional.** A device, security key or NFC tag with a PIN can open with or without it. Turn on **PIN optional** when approving, or tap **PIN optional** on its row (one Face ID check; for a tag, while the notes were opened with that tag). **PIN required** undoes it. A typed PIN is still checked; a wrong one is refused. In the file: `"alt"`, the key wrapped without the PIN.
- **Code optional.** A way in whose Code switch is off now reads "code (optional)": an empty code field is fine, but a typed code is checked and a wrong one is refused.
- An optional PIN or code adds no protection: anyone with the device (or tag) gets in without it.

## 1.15.2 (15 Dec)
- **Pick the authenticator app** (Microsoft · Google · Passwords · Other) when setting up or showing the code's key. iPhone sends every authenticator link to the app in Settings, General, AutoFill & Passwords, Set Up Codes In (Passwords unless changed), and a web page cannot choose another. So for Microsoft and Google the link is hidden and the steps say to copy the key and paste it in that app. The choice is remembered (Microsoft by default).

## 1.15.1 (15 Dec)
- **Show the key for authenticator apps.** While unlocked, shows the key the notes already use (QR code, link, key) so it can be added to Microsoft or Google Authenticator; every app with the same key shows the same code. **Copy the key** copies it (wiped from the clipboard after a minute).
- The setup screen also has **Copy the key**, and says that iPhone opens the link in Passwords, with the steps for Microsoft and Google Authenticator.

## 1.15.0 (15 Dec)
- **Any way in, alone or with the authenticator code.** Each approved device, security key, NFC tag and the passphrase (or recovery code) has its own **Code** switch in the list. So Face ID alone, Face ID + code, Face ID + PIN + code, tag + code or the passphrase alone are all possible. Turning the code on switches it on for every way in; new devices and tags follow **Also need the authenticator code**.
  - In the file: `"code": true` on a recipient. While the file has a code, a way in skips it only when its switch is off (`"code": false`), so 1.13 and 1.14 files ask every way in. Strict mode and a new passphrase keep the setting.
- **Lock screen:** the authenticator code comes first, then Face ID and the NFC tag, then the passphrase, with a note that Face ID, a key or a tag needs no passphrase. Enter in the code field uses Face ID when no passphrase is typed. A missing code says which button to tap again and puts the cursor in the code field.

## 1.14.1 (14 Dec)
- Fix: the iPhone splash screen never showed. Every startup image asked for `prefers-color-scheme`, which iOS does not honour there, so none matched. Now one image per size, without it. Added the iPhone Air (420 × 912). A test checks each link's image and size.
- To see it, remove the app from the Home Screen and add it again: iOS reads splash screens only when the app is added.

## 1.14.0 (14 Dec)
- **NFC tags.** **Add an NFC tag** makes a new way in: a link with a random secret in its `#fragment`, to write to a tag (an NFC writer app on iPhone; **Write to the tag now** on Android Chrome). Holding the phone to the tag opens the notes; the secret is taken out of the address bar at once. A tag can have a PIN. On Android Chrome, **Scan an NFC tag** reads it in the page.
- **Every OWASP list that applies** (`docs/security.md`): the Top 10 2025 (and 2021), the Mobile Top 10 2024, the Client-Side Top 10 and ASVS 5.0 Level 1, each item mapped to code and tests or marked N/A. New in the app:
  - **Trusted Types** enforced by the CSP (`js/tt.js`, one default policy: escaped HTML only, this site's script URLs only, no script text);
  - the notes are **veiled in the background** (nothing in the app switcher) and **lock after 5 minutes** there;
  - a copied recovery code or tag link is **wiped from the clipboard** after 60 seconds;
  - the notes **refuse to unlock inside another site's frame** (the Claude artifact host is allowed);
  - CI installs with `npm ci --ignore-scripts`; a test checks every locked package comes from the npm registry with an integrity hash;
- **Code server hidden** in the app until one is deployed (no Cloudflare for now). Entries that already need it still unlock.
- Earlier in this release, the Top 10 2021 pass:
  - code server: security headers, a 2 KB body limit, id format checks, 10 wrong setup tokens per hour per address, label clean-up, event logs without secrets, Workers observability;
  - PINs need at least 6 characters;
  - `<meta name="referrer" content="no-referrer">`;
  - CI: actions pinned to commit SHAs, `npm audit --audit-level=moderate`, Dependabot for npm and Actions;
  - c8 12.0.0 with `overrides` for glob 15.0.5 and minimatch 11.0.13: `npm audit` finds 0 vulnerabilities;
  - vendored libraries pinned by SHA-256 in a test.
- Fix: closing the Class notes sheet locks the notes at once, so an unlock started right after (for example by a tag) is not cancelled by the late `close` event.

## 1.13.0 (14 Dec)
- **Authenticator codes (Microsoft or Google Authenticator).** Two kinds, both optional:
  - **Code server (real second factor).** A small Cloudflare Worker (`worker/`, free plan) keeps an authenticator secret and part of the key for an entry, and hands that part over only for a live 6-digit code: each code once, 5 wrong codes per 15 minutes, CORS for the app only. Approve a device or security key with **Also need an authenticator code**: it then needs Face ID (or the key), its PIN if set, and a code every time. The share is never in the notes file.
  - **Code on open (in the app).** The notes file can carry an authenticator secret, encrypted with the notes key. After unlocking, the app asks for a code before it shows the notes. It is a speed bump only, and the app says so.
- Set-up shows a QR code, an **Add to the authenticator app** link (for the same phone) and the key to type in. QR codes come from qrcode-generator 2.0.4 (MIT, `vendor/qrcode/`).
- New **Authenticator code** field on the lock screen. The CSP allows `https://*.workers.dev` for the code server.
- On approve, the passkey is made first and the code server is asked after, so Safari still sees the tap.

## 1.12.0 (14 Dec)
- **Face ID + PIN.** A device can be approved with a PIN. It then needs both: the wrapping key comes from the passkey's secret and Argon2id over the PIN. The iPhone passcode alone (which iOS accepts in place of Face ID) no longer opens the notes on such a device. The file keeps only the PIN's Argon2id settings.
- **Security keys.** **Approve a security key** adds a hardware key with hmac-secret (PRF), such as a YubiKey, as another approved entry.
- The list shows how each entry unlocks. **Unlock with Face ID** is now **Unlock with Face ID or key**, with a **Device PIN** field.

## 1.11.1 (14 Dec)
- Fix: after unlocking, **Approved devices** and **Approve this device** did not show on some iPhones. The app waited for the Face ID check before showing them, and on those devices the check never finished. The section now shows at once, and the check gives up after 3 seconds.

## 1.11.0 (14 Dec)
- **Approved devices.** The notes file (vault v3) lists the devices allowed to unlock with Face ID.
  - A random data key encrypts the notes. Each way in wraps that key: the passphrase, a recovery code, and one passkey per approved device.
  - **Approve this device** and **Remove** change the file. The app offers **Download updated vault**, and the change counts once that file is published (send it to Claude).
- **Strict mode.** **Turn off the passphrase** shows a new recovery code (6 groups of 5 letters, about 141 bits). Once you confirm it is saved, only approved devices and that code open the notes. **Turn the passphrase back on** sets a new one.
- Removing a device drops its passkey from the file, but the notes are not encrypted again. To lock out a device that may have kept the key, the notes are re-sealed with a new passphrase.
- Face ID now uses the passkeys in the file, so it works on every device that has them; with iCloud Keychain that is every device on the same Apple ID. The 1.10 per-device Face ID list is replaced.
- `scripts/notes-vault.mjs --recipients` lists the ways in, never a secret. Version 1 and 2 files still open with the passphrase.

## 1.10.0 (14 Dec)
- **Unlock the class notes with Face ID.** After one passphrase unlock, tap **Add Face ID**. Each one is a passkey on that device (WebAuthn with the PRF extension: iOS 18+ Safari, also Touch ID and Windows Hello).
  - The passkey's secret, released only after the face check, wraps the vault key saved on the device. The passphrase is never saved.
  - **Several Face IDs:** add one per person or device, each named, each removable. The site cannot tell faces apart; the device only reports whether the check passed.
  - The passphrase stays the fallback: on a new device, after clearing the browser, and after the notes are re-sealed.
  - It may not work inside the Claude artifact, whose frame can block passkeys. It works on GitHub Pages and the installed app.

## 1.9.2 (14 Dec)
- **Class notes key: Argon2id.** The key now comes from the passphrase through Argon2id, RFC 9106's setting: 64 MiB of memory and 3 passes. It is memory-hard, so guessing passphrases on graphics cards is far slower than with PBKDF2.
  - It is pure JavaScript from `@noble/hashes` 2.5.0 (MIT, audited), kept unchanged in `vendor/noble-hashes/`. There is no build step and no WebAssembly, so the CSP is unchanged.
  - Files sealed with PBKDF2 still open. AES-256-GCM stays the cipher.

## 1.9.1 (14 Dec)
- **Smaller class notes:** the vault went from 4.7 MB to 0.9 MB (−81%).
  - The photos are re-encoded as WebP: at most 1400 px on the long side, quality 50. Handwriting and small book print stay readable.
  - Vault format v2 stores the files' raw bytes inside the encryption, so base64 is applied once instead of twice. Version 1 files still open.
- New `scripts/notes-compress.py` shrinks new photos before sealing.

## 1.9.0 (14 Dec)
- **Docs:**
  - [step map](docs/class-notes.md) of every app step and its source;
  - [user guide](docs/user-guide.md);
  - [decision log](docs/decisions.md), [testing](docs/testing.md), [deploy](docs/deploy.md);
  - this changelog;
  - PRD, architecture and epics brought up to date.
- **Class notes vault:** the typed-out class notes and their photos are encrypted in `notes/notes.enc.json`, using AES-256-GCM with a key from a passphrase (PBKDF2-SHA-256, 600,000 rounds), as base64 text. The new **Class notes** sheet opens them with the passphrase; the typed notes show first, then the photos. Neither the text nor the photos are ever published in readable form.
- **Coverage gate:** `npm run coverage` merges unit and browser (V8) coverage with c8, and requires 100% of lines and functions for every file in `js/`. It runs in `npm run check` and in CI.
- More tests to reach that:
  - unit: `vault`, `store`, the brand logo, SVG options;
  - browser, now 220 checks:
    - the share sheet, iPhone export sharing, the update toast's Reload;
    - error toasts, full and corrupt storage;
    - touch pinch, double tap, trackpad zoom;
    - Reset, Clear checkmarks, PNG export failures, artifact save and copy failures.
- Class notes hardening (from the review):
  - an empty passphrase, or a page without HTTPS, says so before downloading;
  - closing the sheet cancels the download and always clears the field, even in browsers without `<dialog>`;
  - a tap on the sheet's own edge no longer closes it;
  - captions drop their sort number;
  - the service worker finishes storing the vault before it stops.
- Seal script: hidden files left out, other skipped files listed, symlinks followed, atomic write, and `--open` only into an empty folder.
- Node: `engines` matches ESLint 10 (`^20.19.0 || ^22.13.0 || >=24`).
- Offline, only a page load falls back to the app page. Other missing files now fail cleanly, so the notes say "connect once" instead of "damaged file".
- Removed dead code: the placeholder `syncSale`, `syncDen`, `syncPattern` and `syncGarment` functions that `init()` always replaced before use.

## 1.8.1 (13 Dec)
- Landscape: the pattern fills the screen width, and the canvas height follows the drawing.

## 1.8.0 (13 Dec): UI/UX polish (story 5.1)
- **Measure:** Bodice | Skirt at the top. The brand card and the Steps and Pattern titles name the garment.
- **Advanced section:** curves, Reset to Size 8 and the measurement table. Closed by default, and its state is remembered.
- **Pattern:** a bigger canvas, **Fit**, double-tap to zoom, **Full screen** with a step stepper; Esc closes it, and you can swipe on the caption.
- **Steps:** progress bar, **Continue**, **Done & next**, and finished steps fold up.
- **Feedback and access:**
  - busy state on export buttons, and toasts;
  - inputs select their text on focus;
  - reduced motion respected;
  - 44 px tap targets;
  - keyboard and screen-reader fixes.

## 1.7.2 (13 Dec): improvement pass
- Seam allowance bevels sharp corners, so the cutting line never crosses a piece.
- For sale prints have no branding, scale note or grid.
- Step ticks are kept apart for bodice and skirt. The For sale size is saved per profile.
- Line lengths skip cutting lines and notches. The chart note shows only when there are darts.
- Skirt file names, share text and profile summary.

## 1.7.1 (13 Dec)
- Darts below the waist match the darts above:
  - the same opening at the waistline;
  - the point on the dart's centre line;
  - equal legs.
- The 2nd front dart (Pattern 1) continues below the waist, as long as the 1st.
- The side seam is straight through the waist. The chart gives only the length below the waist.

## 1.7.0 (13 Dec)
- **Basic Skirt Block:** steps 1–12 from the notes, **Waist Band** WB1–WB3, cutting step. Bodice | Skirt per profile and in share links (`g=skirt`), and a new Skirt Length field.
- **For sale print:** only the lines and one size line, e.g. `Size 8, B-35.5 W-26 H-38`.

## 1.6.0 (13 Dec)
- Dart lay-out from the book:
  - the back dart is a diamond, with the tip above the waist and the leg below;
  - inward front legs;
  - two darts 1 1/4" apart at 11"–12";
  - a small back dart at 1"–2".
- **Line lengths** switch: the length of every pattern line, on screen and in exports.
- Review fixes: the dart length label, the 2nd back dart never crosses CB, side-seam shift text.

## 1.5.0 (13 Dec)
- Darts below the waist from the **Waist Dart Intake Chart** (Hip − Waist).

## 1.4.0 (13 Dec)
- **Cutting layout** (step C): seam allowance None/3/8/1/2/5/8, grainlines, "Cut 2" and "Cut 1 on fold".

## 1.3.0 (13 Dec)
- **Standard curves**, editable per profile and in share links:
  - armhole through a 45° mark;
  - quarter-ellipse neckline;
  - hip curve.
- `max` review fixes:
  - armhole cap;
  - decimal comma input;
  - degree sign in PDFs;
  - a label clashing with a dart;
  - overlap warning.

## 1.2.1 (13 Dec)
- Landscape support: any orientation, landscape splash screens, a compact tab bar, safe areas.

## 1.2.0 (13 Dec)
- **Pattern 1** (two front darts) and **Pattern 2** (one front dart, the default).
- Darts continue below the waist. Step 22 puts a 3" gap between front and back.
- BMAD Method installed for planning and review.

## 1.1.0 (13 Dec)
- **Features:**
  - profiles (new, duplicate, rename, delete with Undo);
  - share by link, with a preview first;
  - cm, mm and inch-mark input;
  - Guides switch (outline view);
  - install hint and Install button.
- **Branding:** logo, icons, splash screens, About sheet, branded exports.
- **Production:**
  - storage that never throws, with schema v2 and v1 migration;
  - update and error toasts;
  - Content-Security-Policy;
  - axe-clean accessibility;
  - CI with deploy after the tests pass.

## 1.0.0 (13 Dec)
- **The Basic Bodice Block PWA:**
  - steps 1–20 and "How to remove the second front dart", every calculation shown;
  - the pattern drawn to scale;
  - a step-by-step view.
- **Exports:**
  - PNG (150 dpi), SVG (inches);
  - PDF fit to one page;
  - full-size tiled PDF, with a cover page, test square and alignment marks;
  - steps PDF;
  - copy calculations.
- Hosted on GitHub Pages and as a Claude artifact.
