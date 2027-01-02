# Story 11.9: One organization, online on every approved device

Status: in-progress (1.58.0)
Parent: story 11.0 (G2, G3, §4F), after stories 11.5, 11.6 and 11.8

## Story
As the owner of an atelier, I want my devices and my people's devices to share everything by themselves under one organization ID, each as far as its role goes, so that what is done on one is on the others, and a device that is not in it keeps to itself.

The user asked (1 January 2027): "make all data and profiles per devices approved autosync to github but encrypted", and, asked whether devices share or keep apart: "separate copy unless maybe theres an organization id that will allow online sync between roles and devices". Before that: "clients in dressmaker should be same clients in studio". On 2 January: "im not sure how to handle organizations in studio if two owners have different list of clients. for this, maybe merge everything first but add option to modify it like allow matching only. also allow creation of multiple organizations".

## Today (1.57.0)
- Every approved device has its own encrypted backup. Devices in the shared Studio sync its records, but only once the Studio was opened on them, and nothing says to what they belong.
- There is one Studio for the whole repository: a friend with an approved device can only ask to join it, and cannot share a Studio of their own between two devices.
- A new device needs two approvals: one for the app, with one safety code, then one for the Studio, with another.
- Of a Dressmaker's profile only the name, the measurements and the next fitting reach the other devices. The garment, the style, the curves, the notes and the spec sheet stay where they were made.

## Acceptance Criteria
1. The Studio there is becomes the first organization, by itself, and gets an ID of eight letters and figures that are easy to read out. It is shown in Studio › Settings and on the Approved devices page, where it can be copied or sent. It never changes. Whoever knows it has no access by that.
2. A device that is in no organization keeps its records and its own backup to itself. It says so, and offers two ways: type an organization's ID and ask to join, or start one. An organization has a name, which only its devices can read.
3. **One approval.** A new device's request carries its Studio key. Whoever approves it on the organization's owner's device compares one safety code and chooses: only its own backup, or a role. With a role it is in the organization as soon as it is approved, also with a role that sees money: no second request, no second code.
4. A device approved for only its own backup can be given a role later with one choice, without comparing again. One approved before this version asks with the ID, and is let in as before.
5. In the organization these are the same on every device, as far as its role sees them: clients, measurements, the Dressmaker's and the Designer's profiles, designs, orders, stock, money and the log. The profiles go to owner, designer and pattern maker.
6. What a profile shares: garment, style, dart and curve choices, size for sale, the steps that are done, notes, the spec sheet's materials, and the look without anything that was fitted to a face.
7. Before a device's own clients go to an organization its person chooses: **everything** (what is ticked at first), **only the clients both have**, **one by one**, or **nothing: what is here stays apart**. The choice can be changed later. A client that is not shared stays on this phone only; the Dressmaker shows it and can change it. A device that was let in while nobody looked asks this first: before the answer nothing goes there, and nothing comes.
8. Two people change the same: the later change stays, and the earlier one is in the Audit Log. A ticked step is no entry in the log.
9. It syncs by itself after the app is unlocked, without opening the Studio, and shortly after a change, in the Dressmaker too. Without a connection it waits.
10. **Several organizations.** Whoever has an approved device can start as many as they want, and a device can be in several (an accountant of two ateliers). Each has its own files on GitHub, its own keys and its own records on the phone. One is open at a time, in the Studio and in the Dressmaker, and switching takes one tap. Nothing crosses over.
11. Taking a device out works as before: new keys, and it reads nothing new.
12. No device registers again. Devices on 1.54 to 1.57 stay in, with what they know.
13. **Two owners with different clients.** In one organization the lists become one: a client with the same name and the same measurements is one client and belongs to both, any other stays beside it. Each client says whose it is, and the list shows all, one's own, or those in common. Before a phone joins with orders or money of its own, the app says how many, and that they go into the same books. Prices, stages and closed books stay as the organization has them. Two orders with the same number stay two orders.
14. Never shared: the 3D face, its photo and the numbers fitted to it; locks, passkeys, device keys and the readable GitHub token.

## Dev Notes
- The ID is in the keys file, under the owner's signature. The first organization stays on the branch `studio-data`; each further one has `org-<id>`.
- The registration request (`js/faceid.js`, v2) has sealed metadata: the Studio key goes in there, so the request's safety code covers it. Older approvers ignore it.
- A client's draft is a record of its own type, `draft`, one for each client (`js/drafts.js`). `js/studio/people.js` keeps both sides the same, as it does for names and measurements.
- Each organization has a room of its own on the phone: three databases and the roles of the people there (`js/studio/rooms.js`). The first one keeps the names there are. A profile says whose room it is in (`org`).
- An iPhone does not let a web app sync while it is closed.
