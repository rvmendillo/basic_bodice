# Backup and restore

| Backup | Made | Opens with | Brings back |
|---|---|---|---|
| **On GitHub** | by itself, after changes, at most every 10 minutes; or with one tap | your Face ID passkey | everything on this phone: profiles, settings, the Studio of every organization on it, and the owner's place in each |
| **In a file** | by hand | your Face ID passkey, a passphrase, or either | the Studio of the organization that is open, and the owner's place in it |
| **An organization's own files** | by themselves, on every device in it | the keys on each device | its records, for a device the owner lets in |

So there is a backup for each device, and the files of each organization.

**One passkey for all of it:** the one you open the app with. There is nothing new to set up, no passphrase to invent and no token to type. One file with a passphrase is still worth having: if you ever lose the passkey, it is the only one that opens.

## On GitHub
An approved phone that you unlock with Face ID makes it by itself. The first time it says so and asks.
- **Now:** Studio › **Settings** › **Save a backup** › **Back up to GitHub now**, or the same button in About › **Backup on GitHub**. Both say when the last one was made.
- **You came in with the passphrase?** Then it waits. The button asks for Face ID once, and from then on it goes by itself again.
- About › **Backup on GitHub** has the switch.

**The phone is lost or was cleared:**
1. Approve the new phone, or restore this one with Face ID on the lock screen. Use the same passkey (iCloud brings it along).
2. The app offers the newest backup: **Restore it now**. Later: About › Backup on GitHub › **Restore from GitHub**, and choose the day.
3. For the owner's Studio: tap **Sync now** once. This phone is the owner again. With several organizations, do it in each.
4. Remove the lost phone, and [change the GitHub token](../user-guide.md#the-studio-on-several-devices).

What is newer on the phone stays, and nothing is there twice. What is in it and who can see what: [user guide](../user-guide.md#backup-on-github).

## In a file
1. Studio › **Settings** › **Save a backup**.
2. Tap **Save the backup file**. It opens with your Face ID. If you type a passphrase of 10 or more characters too, it also opens without that passkey.
3. Keep the file off the phone: Files, iCloud Drive, a computer. Keep the passphrase somewhere else.

Without Face ID on your lock, a passphrase is needed. Do it on the owner's device, online, before you change phones. Settings says when the last one was made.

**What is in it:** every record with its photos, archived, voided and deleted ones too, and the audit log, all still encrypted; and the keys, which only your passkey or the passphrase opens (the passphrase through Argon2id).

## Restore a file
1. On the device: Studio › **Settings** › **Restore a backup**.
2. Choose the file, and type its passphrase if it has one. Without one, Face ID is asked for.
3. Tap **Sync now** if the Studio is shared.

What is newer on the device stays. Nothing is erased by restoring. A file of another organization is refused: open that one first.

**The owner's phone is lost:** approve a new phone, restore the owner's backup there, then **Sync now**. It is the owner's device again. This needs a file that was saved on the owner's device while it was the owner's; on an iPhone, one saved with 1.54.1 or later. Then remove the lost phone and [change the GitHub token](../user-guide.md#the-studio-on-several-devices).

A file without a passphrase needs version 1.57.0 or later. Files from before open as before.

## Other copies
- **Export** (Studio › Settings › Export): tables as CSV, or everything as JSON. They can be read without this app and are not encrypted: keep them somewhere safe. They cannot be restored.
- **The organizations on GitHub:** the sealed files on the branches `studio-data` and `org-…`. If they are deleted there, the owner's **Sync now** puts them back, and each device sends what it has again.
- **Automatic backups** on the phone (About › Automatic backups) hold the last ten states of your profiles. The Studio's records keep their own earlier states: Audit Log, **Bring it back**.
