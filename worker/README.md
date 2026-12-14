# Code server for the class notes (Microsoft or Google Authenticator)

A small Cloudflare Worker that makes authenticator codes a real second factor for the class notes. It runs on
Cloudflare's free plan.

- Each entry holds an authenticator secret and a random 32-byte **share**, kept in Workers KV.
- `POST /share {id, code}` returns the share only for a live 6-digit code. Each code works once, and an entry
  allows 5 wrong codes per 15 minutes.
- `POST /enroll {token, label}` makes an entry. It needs the setup token you choose (`ENROLL_TOKEN`).
- The share is never written to the public notes file. An entry approved with "Also need an authenticator code" opens
  only with Face ID (or the security key, plus its PIN if set) **and** a live code.
- Only `https://rvmendillo.github.io` may call it from a browser (CORS).

## Deploy (once)

You need a free Cloudflare account and Node.js. Run these in this `worker/` folder.

1. Log in:
   ```bash
   npx wrangler login
   ```
2. Create the storage and copy the `id` it prints into `wrangler.toml`:
   ```bash
   npx wrangler kv namespace create NOTES2FA
   ```
3. Choose a long setup token and store it as a secret. Keep it private; it is only needed to add entries:
   ```bash
   npx wrangler secret put ENROLL_TOKEN
   ```
4. Deploy, then note the URL it prints, for example `https://notes-2fa.<you>.workers.dev`:
   ```bash
   npx wrangler deploy
   ```

## Use it in the app

1. Open Class notes and unlock.
2. Under **Approved devices**, turn on **Also need an authenticator code**, and fill in the Worker URL and the setup token.
3. Tap **Approve this device** (or **Approve a security key**). Scan the QR code with Microsoft or Google Authenticator,
   type the code it shows, and tap the button again.
4. Download the updated vault and send it to Claude to publish.
5. To unlock: type the current code in **Authenticator code**, then tap **Unlock with Face ID or key**.

If the Worker or its KV entry is lost, entries that need it can no longer open the notes. The passphrase (or the
recovery code) still can.
