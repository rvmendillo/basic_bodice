# Story 10.4: Every score we control at 100 (web 1.46.0, native 1.6.0)

Status: in-review

## Acceptance criteria
1. Requests are v2:
   - signed over every field;
   - `ts` and `exp` (7 days);
   - base64url throughout;
   - name, owner and place sealed to the approvers' key;
   - v1 still read.
2. An expired request is renewed with the same key: by a button on the web, and on its own in the native app.
3. Lighthouse is 100 in every category, mobile and desktop, and CI checks it.
4. Approved devices are unchanged. The users file only gains `apk` and `ask`.

## Review Triage Log (inline adversarial and edge-case pass)
- **Patched:**
  - the static lock text would have shown "register" to approved devices, so the lock clears it unless the screen is the register-only one;
  - `publicOf` had an unreachable branch, now removed;
  - the e2e checks now read requests through the app's own reader.
- **Kept:**
  - before an approved device first publishes with 1.46.0, the box is readable (no `apk` yet), and this is documented;
  - the signature uses the device's own key, so a whole request swapped in transit is caught by the safety code, not by the signature (documented).
- **Not verifiable here:** the native v2 request is checked by its own Swift test (signature, box, expiry) in CI. The web and native formats match by the same field list. A device test confirms the pair.
