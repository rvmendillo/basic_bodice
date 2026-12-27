# Design

## Context
Devices sync through files on a branch that every approved device, and anyone with the token, can write. There is no server to ask who may do what. GitHub answers reads up to a minute late, and a write's answer can be lost. The first Studio is already shared, with one device and its records.

## Goals / Non-Goals

**Goals:** the owner's word decides who is in and with what; no recorded change is lost; what was shared before 1.54 goes on.

**Non-Goals:** stopping someone who holds the token from deleting files or filling the branch (the token is the owner's to change); hiding from a device that was let in what it could already read; telling an attacker who has the token and time from a person with the same 6-digit code.

## Decisions
- **An owner key (ECDSA P-256), whose private half only the owner's devices hold.** It signs one text with everything in `keys.json` but the requests: devices, roles, roles given beforehand, backups, and a hash of all sealed keys. Each device remembers the owner key it first saw and the last turn. Rejected: signing each entry alone (entries could be removed or mixed), and a signature by each device (a stolen token still writes as anyone new).
- **A turn that only goes up** (the time, or one more). An older list is refused, retried for a moment (GitHub may answer late), and then put right by the owner.
- **A new owner key when an owner's device is taken out**, signed by the one before, so that devices that were away find their way.
- **Records merge per field by a hybrid clock**, money and stock are events applied once, and a device writes only its own files. A device's next file is written in one step with the record of what it holds, and a lost answer is found out by reading the file back.
- **Tidying a device's own files never drops what another device wrote** into them.
- **A backup has its own key pair.** Its public half is registered in the list, and the current keys are sealed to it at every change, so a file saved last month still opens the keys of today. Rejected: keeping every old key in the file (it would not have the newer ones).
- **The token** has one source in `js/app.js`: the person's own, else the shared one. The users file's copy is opened with a key that is kept only in memory after the app is unlocked with a way in that opens it.
- **QR:** the request is written as digits, which QR codes store most compactly, and drawn 8 pixels per square; the scanner asks for a 1080p picture. jsQR is used where the browser has no detector of its own (iPhone).

## Risks / Trade-offs
- After an owner's phone is lost, it still holds the old owner key and the token until both are changed. The guide says to do both.
- The Studio's keys are in this device's storage, not under the app lock's key: the Studio opens without asking again. Whoever opens the app past its lock on that device opens the Studio with that person's role.
- Two devices offline can each turn one quotation into an order; both are kept, and one can be archived.
