# Story 7.2: The face from my photo, pixel for pixel, and my hairstyle

Status: done

## Story
As someone who matched my face, I want the 3D person to wear my actual face (skin, features, colour) from the photo and
a hairstyle like mine, so the person looks like me, while the photo stays on my phone.

## Acceptance Criteria
1. **Face texture.** After a match, the photo's face is warped piece by piece (the 468 face points, triangle by
   triangle) onto the person's face texture, feathered at the edge and colour-matched to the skin. Eyes and the inside
   of the mouth stay the model's.
2. **Checker, pixels.** Besides the landmark error, the checker renders the textured face, finds its points again and
   reports the pixel likeness (SSIM over the face) of the render against the photo.
3. **Hairstyle.** The hair is segmented on the device (MediaPipe hair segmenter); length, width, fringe and bulk pick the
   nearest of the 9 hairstyles, with a confidence; the hair colour is the hair's median. The user can change it.
4. **Kept encrypted on this phone (constitution VI, 1.2.0).** The face texture is AES-GCM encrypted under this device's
   non-extractable key, in IndexedDB; never synced, exported or uploaded. "Delete face" removes it. The photo itself is
   still dropped.
5. **Served by the site.** The models and files come from the site on first use and are cached; nothing is installed.
6. `npm run check` at 100%, `e2e:pages`, `perf`; BMAD code review.

## Decision
"match the face pixel by pixel to produce hyperrealistic results, also if you can try to match hairstyle"; face photo:
"Keep, encrypted on phone".
