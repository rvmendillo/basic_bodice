# Story 10.4: Automatic backups with Face ID, no passphrase

Status: done

## Story
As a user, I want my profiles backed up automatically without typing a passphrase, and able to restore them on another device.

## Acceptance Criteria
1. A backup with no passphrase is sealed with a key derived from the app lock's Face ID secret (PRF of the synced passkey): any device with that passkey and its Face ID opens it.
2. While the app is unlocked with Face ID, a backup is made a little after each change (skipped when nothing changed); the last 10 per user are kept on this device (ciphertext only), listed in About › Automatic backups with Restore; Save the latest to Files.
3. A Face ID backup file restores with the same Face ID (this session's key, or one more Face ID for a file from another device); passphrase backups still work.
4. Removing a user removes their automatic backups. Never the class notes or their keys.
