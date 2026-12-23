## 1. Token
- [x] 1.1 Classic tokens accepted with a warning; others refused
- [x] 1.2 A token shared with every approved device in the users file (encrypted), and Stop sharing
- [x] 1.3 Publishing with the person's own token, else the shared one

## 2. Face ID restore
- [x] 2.1 A restore copy without a PIN added after a Face ID unlock, with the app's place, published by itself
- [x] 2.2 Restore with Face ID alone on the lock screen; only this app's entry; the move published by itself
- [x] 2.3 A PIN removes the copy without one; entries with a PIN or a code server never get one

## 3. Size, tests, docs, release
- [x] 3.1 Match my face's UI loaded on demand (shell within 320 KB)
- [x] 3.2 Unit and browser tests, 100% of lines and functions
- [x] 3.3 The user's classic token shared in the live users file (encrypted)
- [x] 3.4 Docs and version 1.43.0
