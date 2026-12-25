## Why
The user asked whether the matched face was already hyperrealistic. The face shape and pixels were theirs, but the head mesh, the skin's lighting, the hair and the eyes were the stock avatar's. The user asked to do all of these first (story 9.9).

## What Changes
- With a TrueDepth scan, the head is four times denser, and its front follows the scanned surface.
- The skin has its own lit material, with light coming back out of the skin; the CPU render uses wrapped light for skin.
- The hairstyle's texture and the irises are coloured from the photo.
- These are sealed on the phone with the face, and deleted with it.

## Impact
- Native app only (`ios/`): FaceKit (`FaceDetail.swift`, `HeadRender.swift`), the match, the store, the scene and `Skin.metal`.
- The web app is unchanged. Constitution VI holds: everything stays on the phone, encrypted.
