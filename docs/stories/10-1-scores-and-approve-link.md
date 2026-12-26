# Story 10.1/10.2: Scores to 100, and approving with a QR code

Status: in-review

## Story
The user asked:
- to raise the web app's security score to 100, measured holistically across all scorings and other practices;
- for approved devices to keep working;
- for new devices to skip the authenticator code by default;
- for a new device to be approved by QR code or link.

## Acceptance criteria
1. **Lighthouse:** Best Practices, Accessibility and SEO are 100 in mobile and desktop modes, and Performance is at least 95. CI checks it.
2. **Lock first:** the lock screen is the first paint, and nothing of the app shows before it.
3. **Approved devices:** they open as before. No storage, vault, users-file or address change.
4. **Authenticator code:** new approvals default to not needing it.
5. **Approve link:** a registration shows a QR code and an approve link. Opening it on an approved device fills the request in, names who it is from and clears the address. Approving still needs a tap.

OpenSpec: `add-scores-and-approve-link`.

## Review Triage Log (inline adversarial and edge-case pass, then code review)
- **Kept:**
  - An approve link can carry any name and owner, so an attacker can pick a familiar one. The approver still has to unlock the notes and tap Approve, and the message says "Approve it only if you know this device".
  - If the app's code cannot load, the page stays on its lock screen, so it fails closed. Before, the app's screens could show.
- **Patched:**
  - The `else` chain broken by the first edit of `boot()`. An explicit `lock-open` flag now records that the lock screen ran.
  - The e2e race on Switch user: the test now waits for the user tiles, not for the lock, which shows at once.
- **Checked:** the vault, users file, lock record and device-key formats are unchanged. The full e2e suite (739 checks), coverage and lint all pass.
