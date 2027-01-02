# Backup and restore

| Copy | Made | Opens with | Brings back |
|---|---|---|---|
| **Your own copy on GitHub** | by itself, after changes, at most every 10 minutes | your Face ID passkey | everything: profiles, settings, the Studio, and the owner's place in it |
| **A backup file** | by hand | its passphrase | the Studio, and the owner's place in it |
| **The shared Studio** | by itself, on every device in it | the keys on each device | the records, for a device the owner lets in |

Keep a backup file even with copies on GitHub: if you lose the passkey, it is the only one that opens.

## Your own copy on GitHub
An approved phone that you unlock with Face ID makes it by itself. The first time it says so and asks. About › **Copies on GitHub** shows when the last one was made and has the switch.

**The phone is lost or was cleared:**
1. Approve the new phone, or restore this one with Face ID on the lock screen. Use the same passkey (iCloud brings it along).
2. The app offers the newest copy: **Restore it now**. Later: About › Copies on GitHub › **Restore from GitHub**, and choose the day.
3. For the owner's Studio: tap **Sync now** once. This phone is the owner again.
4. Remove the lost phone, and [change the GitHub token](../user-guide.md#the-studio-on-several-devices).

What is newer on the phone stays, and nothing is there twice. What is in a copy and who can see what: [user guide](../user-guide.md#copies-on-github).

## Save a backup
1. Studio › Today › **Settings** › **Save a backup**.
2. Type a passphrase of at least 10 characters, and keep it apart from the file.
3. Save the file off the phone: Files, iCloud Drive, a computer.

Do it on the owner's device, online, once a month and before you change phones. Settings says when the last one was made.

**What is in it:** every record with its photos, archived, voided and deleted ones too, and the audit log, all still encrypted; and the keys, which only the passphrase opens (Argon2id). There is no way to open it without the passphrase.

## Restore a backup
1. On the device: Studio › Today › **Settings** › **Restore a backup**.
2. Choose the file and type its passphrase.
3. Tap **Sync now** if the Studio is shared.

What is newer on the device stays. Nothing is erased by restoring.

**The owner's phone is lost:** approve a new phone, restore the owner's backup there, then **Sync now**. It is the owner's device again. This needs a file that was saved on the owner's device while it was the owner's; on an iPhone, one saved with 1.54.1 or later. Then remove the lost phone and [change the GitHub token](../user-guide.md#the-studio-on-several-devices).

## Other copies
- **Export** (Settings › For your accountant): tables as CSV, or everything as JSON. They can be read without this app and are not encrypted: keep them somewhere safe. They cannot be restored.
- **GitHub:** the sealed files on the branch `studio-data`. If they are deleted there, the owner's **Sync now** puts them back, and each device sends what it has again.
- **Automatic backups** on the phone (About › Automatic backups) hold the last ten states of your profiles. The Studio's records keep their own earlier states: Audit log, **Bring it back**.
