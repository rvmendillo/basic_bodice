# Deploy and release

The app is static files. It is published in two places:
- **GitHub Pages:** <https://rvmendillo.github.io/basic_bodice/>, from the `gh-pages` branch: `scripts/build-pages.mjs` writes the site into `_site/`, minified, with each file's hash in `sw.js` and in every reference to a program file (`?v=…`).
- **A Claude artifact:** a copy of the same files.

## Release checklist

1. Work on the default branch, `claude/elegant-hypatia-p824w3`.
2. Set the new version. `npm version` updates `package.json` and both fields in `package-lock.json`:

   ```bash
   npm version 1.9.0 --no-git-tag-version
   ```

   Then set the same version by hand in:
   - `js/version.js`;
   - `sw.js` (`VERSION`; the build adds the file hashes and names the cache);
   - `tests/e2e/run.mjs` (the About check).

   A unit test fails if `js/version.js`, `sw.js`, `package.json` and `tests/e2e/run.mjs` differ.
3. Add the version to [CHANGELOG.md](../CHANGELOG.md), and any new request or decision to [decisions.md](decisions.md).
4. Run the full gate:

   ```bash
   npm run check
   ```

5. Commit and push the default branch. CI runs two jobs, the full gate in Chrome's engine and the published build in Safari's (`npm run e2e:safari`), and deploys the built site to `gh-pages` only when both pass.
   - The app itself commits to this branch too (`notes/users.enc.json`, `studio.pub`). If the push is refused: `git fetch origin claude/elegant-hypatia-p824w3`, merge, push again.
   - Check the live site: `js/version.js` has the new version, and files match the hashes in the live `sw.js`. Browsers may keep a file for 10 minutes; the app checks the hashes, so it never mixes versions.
6. Republish the Claude artifact (below).
7. If the screens changed, regenerate the store assets (below).

## GitHub Pages

CI (`.github/workflows/ci.yml`) deploys only from the default branch, and only after the tests pass in both engines. To deploy by hand, run `npm run check` on the default branch first, because this skips the gate and publishes what is checked out:

```bash
scripts/deploy-pages.sh
```

Never push the source itself to `gh-pages`: without the build, `sw.js` has no file hashes, and phones could not check what they store.

`gh-pages` holds only the served files (no docs, tests or scripts). The repository is public, so the class-note photos are never committed as images: only the encrypted vault files are (see below).

## The Studio's branches

The app writes to branches of its own; nothing is deployed from them, and nothing there should be edited by hand. The workflows leave them out (`branches-ignore`).
- **`studio`:** render requests and answers, all sealed. A push of a request starts that branch's own copy of `.github/workflows/studio.yml`, which takes the scripts from the default branch. To change the workflow itself, change it on the `studio` branch too.
- **`studio-data`:** the Studio's sealed records, the sealed Audit log and its signed list of devices. Its commits say `[skip ci]`.
- **`copy-…`:** one for each person on each approved device, with the encrypted copies of what they have there: always a single commit, replaced by the next one. Delete one only from the app (About › Backup on GitHub).

`studio.pub` on the default branch is the public half of the studio key. The app publishes it (**Set up the studio…**) and saves the private half as the `STUDIO_KEY` Actions secret.

## Claude artifact

The artifact gets the app files:
- `index.html`, `manifest.webmanifest`, `sw.js`;
- `css/`, `js/`, `icons/`;
- `notes/notes.enc.json`.

`index.html` goes in **without** its Content-Security-Policy meta tag. The artifact host applies its own policy, and the page's meta would block the host's runtime. Make that copy with:

```bash
grep -v Content-Security-Policy index.html > /tmp/art-index.html
```

Publish the files with the artifact tools, using `/tmp/art-index.html` as `index.html`. The artifact is shared publicly, so a republish must say so (`shared_live: public`).

Inside the artifact frame, downloads go through the artifact's download capability, and the reset confirmation is drawn in the page in place of `confirm()`.

## Store assets

`scripts/store-assets.mjs` (`npm run store`) makes:
- App Store screenshots (iPhone 6.9" and 6.5", iPad 13", light and dark, landscape);
- Messenger JPEGs;
- the narrated app preview and ad videos.

Everything goes into `store/` (see `store/README.md`). It needs `ffmpeg`. Narration uses [Piper](https://github.com/rhasspy/piper); without it the videos get a silent track.

```bash
pip install piper-tts   # the piper command (Python package)
PIPER=$(which piper) PIPER_VOICE=/path/to/en_US-ryan-high.onnx npm run store
```

The voice is the male `en_US-ryan-high` (from rhasspy/piper-voices; keep its `.onnx.json` next to it). The videos type the Size 8 values, show the pattern full screen, and the exact image the PNG export saves, then the class notes, devices and users. The notes, devices and users on screen come from a made-up vault and made-up users built in the script; the real notes are never used. Do not commit `store/` while a run is still writing it.

The detailed walkthrough (`store/video/walkthrough-1080x1920.mp4`, `walkthrough-1920x1080.mp4`, `walkthrough.vtt`) comes from `scripts/walkthrough.mjs`:

```bash
PIPER=$(which piper) PIPER_VOICE=/path/to/en_US-ryan-high.onnx npm run walkthrough
```

It walks through every feature in 10 chapters on demo data, with Face ID simulated by a virtual authenticator.
The videos recorded before 1.57.0 were taken out on 2 January 2027 (story 12.2). New ones follow once the layout is final.

Icons, favicon, splash screens and the social image come from the logo in `js/brand.js`:

```bash
npm run brand
```

## Code server (authenticator codes)

The optional Cloudflare Worker in `worker/` is deployed by the owner from their own Cloudflare account; see
`worker/README.md`. It is not part of GitHub Pages, and no Cloudflare token or setup token is ever committed or given to
Claude. If the Worker's URL changes, entries that use it must be approved again.

## Publishing a vault change from the app

Approving or removing a device, and the other changes to the ways in, happen in the app. With a publisher's own token (About › Publishing, story 10.9), the app commits `notes/users.enc.json` itself to the default branch and to `gh-pages`. CI then tests the source and deploys it as usual. Without a token, the change is a downloaded `users.enc.json`. To publish one:
1. Check it with `node scripts/notes-vault.mjs --recipients <file>`.
2. Copy it over `notes/users.enc.json`.
3. Run `npm test`: the committed-vault test checks its structure.
4. Commit and deploy.

Because the app can publish, `git pull` before a deploy by hand: `scripts/deploy-pages.sh` stops when the local users file differs from the one on origin, so it never puts back an older file. It also stops when origin cannot be checked. In CI, the deploy of an older commit stops the same way when a newer users file was published meanwhile; the newer commit's run deploys it.

The file is encrypted, so it is safe to send.

## Class-notes vault

`notes/notes.enc.json` holds the class notes, encrypted: the typed-out text (a `.md` file) and the photos.
- AES-256-GCM, with a key from the passphrase (Argon2id: 64 MiB, 3 passes; random salt and IV; since 1.9.2, before that PBKDF2-SHA-256);
- written as base64 text.

Base64 alone would not hide anything. The encryption does, so the file is safe on a public site as long as the passphrase stays private.

To change the passphrase, re-key the vault. Type each passphrase at a hidden prompt (`read -rs`), so it never lands in your shell history or in a file.

1. Enter the **old** passphrase:

   ```bash
   read -rs NOTES_PASSPHRASE && export NOTES_PASSPHRASE
   ```

2. Open the vault into an empty private folder. `notes-private/` is ignored by git; an empty folder outside the repo also works.

   ```bash
   node scripts/notes-vault.mjs --open notes/notes.enc.json notes-private
   ```

3. Enter the **new** passphrase:

   ```bash
   read -rs NOTES_PASSPHRASE && export NOTES_PASSPHRASE
   ```

4. To add new photos, put them in `notes-private/` and shrink them first. This needs Python with Pillow (`pip install pillow`):

   ```bash
   python3 scripts/notes-compress.py notes-private notes-small
   ```

   It writes WebP at most 1400 px on the long side, quality 50, which keeps handwriting readable at about a quarter of the size. `.md` notes are copied as they are. Then seal `notes-small` in place of `notes-private` below, and delete it at the end too.

5. Seal the folder. Files are sorted by name. Each caption is the file name without its extension and without a leading sort number ("00 Typed notes.md" shows as "Typed notes" and comes first). Hidden files are left out, and any other file it does not seal is listed.

   ```bash
   node scripts/notes-vault.mjs notes-private
   ```

6. Check the new vault opens with the new passphrase and gives back the same files, before deleting anything:

   ```bash
   node scripts/notes-vault.mjs --open notes/notes.enc.json /tmp/notes-check && diff -r notes-private /tmp/notes-check
   ```

7. Clean up:

   ```bash
   rm -rf notes-private notes-small /tmp/notes-check && unset NOTES_PASSPHRASE
   ```

8. Commit only `notes/notes.enc.json`, then deploy. Never commit the photos or the `.md` notes.

The typed notes use a small Markdown subset (`js/md.js`), and any HTML in them shows as text:
- `#` headings;
- paragraphs (lines join; a blank line starts a new one);
- `-`, `*` or `1.` lists, nested by indent;
- `|` tables, where a `|---|` row right after the first row makes that row the header;
- `>` quotes;
- `**bold**`, `*italic*`, `` `code` `` and `[text](url)` (shown as text).

There are no horizontal rules and no hard line breaks.

Things to know:
- Use a long passphrase, at least 5 random words or 20 random characters. The file is public, so a weak passphrase can be guessed offline.
- A new passphrase does not lock older copies of the file kept in git history: the old passphrase still opens them. If an old passphrase may have leaked, assume those photos are exposed.
- Tests never use the real passphrase. They build their own vault with a test passphrase.
