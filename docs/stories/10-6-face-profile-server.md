# Story 10.6: A closer profile from a free public server, opt-in

Status: done

## Story
As a person matching my face, I want the option of a closer profile (nose, brow, chin) from a free server, knowing that it uploads my photo, so that the 3D person looks more like me from the side.

## Acceptance Criteria
1. Match my face offers "Improve the profile on the free server…" after the match on the phone. Nothing is sent unless the person taps it and confirms a warning that names the server (Pixel3DMM on Hugging Face) and says Hugging Face and the server's author receive the photo and may keep it; each time.
2. The photo is re-encoded (JPEG from the pixels shown, so no location or other metadata) and sent with the person's Hugging Face token when given (Bearer, to the server's host only). The token is kept on the phone only when "Remember the token on this phone" is on.
3. The server's FLAME head (GLB) is lined up with the photo on the eyes (its eyeballs onto the irises), seen from the camera (depth buffer, eyeballs left out), and read at the 468 face points; far depths (an open mouth) and uncovered points are left out; a head covering under 90% of the points or with its nearest point off the nose tip by over a quarter of the eye distance is refused.
4. The depth is turned back by the head's own turn (MediaPipe's matrix), scaled to the body and placed at the fitted face's mean depth; the 1:1 shape moves each face point to its depth too (harmonic field, the rest of the head unchanged) and the face geometry check adds "Profile on the 3D face's (1:1)". The shape keeps its depth (packed with dy; older shapes open as before).
5. Every failure (quota, refused token, busy, unreachable, no face, a changed server) says so in words, and the match made on the phone stays.
6. Constitution VI amended (1.3.0) for this one opt-in exception. Tests use a mocked server and a made-up head only.
