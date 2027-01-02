# Backup and restore

The Studio's records are on each device, and, when the Studio is shared, encrypted on GitHub. A backup file is the third copy, and the only one that can make a new phone the owner's.

## Save a backup
1. Studio › Today › **Settings** › **Save a backup**.
2. Type a passphrase of at least 10 characters, and keep it apart from the file.
3. Save the file off the phone: Files, iCloud Drive, a computer.

Do it on the owner's device, online, once a month and before you change phones. Settings says when the last one was made.

**What is in it:** every record with its photos, archived and cancelled ones too, still encrypted; and the keys, which only the passphrase opens (Argon2id). There is no way to open it without the passphrase.

## Restore a backup
1. On the device: Studio › Today › **Settings** › **Restore a backup**.
2. Choose the file and type its passphrase.
3. Tap **Sync now** if the Studio is shared.

What is newer on the device stays. Nothing is erased by restoring.

**The owner's phone is lost:** approve a new phone, restore the owner's backup there, then **Sync now**. It is the owner's device again. This needs a file that was saved on the owner's device while it was the owner's; on an iPhone, one saved with 1.54.1 or later. Then remove the lost phone and [change the GitHub token](../user-guide.md#the-studio-on-several-devices).

## Other copies
- **Export** (Settings › For your accountant): tables as CSV, or everything as JSON. They can be read without this app and are not encrypted: keep them somewhere safe. They cannot be restored.
- **GitHub:** the sealed files on the branch `studio-data`. If they are deleted there, the owner's **Sync now** puts them back, and each device sends what it has again.
- **Automatic backups** with Face ID (About › Automatic backups) hold the profiles, not the Studio yet.
