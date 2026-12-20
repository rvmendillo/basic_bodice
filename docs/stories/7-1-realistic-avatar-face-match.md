# Story 7.1: A realistic, customizable person, face matched from a photo

Status: in-progress

## Story
As someone drafting a block for myself, I want the 3D view to show a real-looking person, female or male, that I can
dress up (hair, skin, eyes, fabric) and whose face I can match from my own photo, so the fitting feels like seeing the
garment on me rather than on a mannequin.

## Acceptance Criteria
1. **Realistic person.** The 3D body has a photo-based skin texture, eyes, eyebrows, eyelashes and hair, all from
   MakeHuman's CC0 assets on Anny's body (Apache-2.0). Female and male bodies; both shaped to the measurements.
2. **Customize (like Sims).** Body (female or male), hairstyle (or none), hair colour, skin colour, eye colour and fabric
   colour. Saved per profile (`prefs.look`).
3. **Colour picker, sRGB with alpha.** Saturation-value square, hue and alpha sliders, `#RRGGBBAA` and `rgba()` fields,
   presets. Keyboard and VoiceOver usable; 44 px targets. Alpha on the fabric shows a sheer fabric.
4. **Match my face.** Choose a photo; face landmarks are found on the phone (MediaPipe Face Landmarker, in a worker),
   the face shape weights are fitted, and skin, hair and eye colours are sampled to prefill the pickers.
5. **Checker.** Before and after errors (normalised by the distance between the eyes), errors per region, the landmarks
   drawn over the photo, and a verdict: Good (under 4%), Fair (4–7%) or Poor. A turned face (over 20°), no face or
   several faces are refused with a hint.
6. **Privacy (NON-NEGOTIABLE).** The photo never leaves the phone and is never stored: only the fitted numbers are kept.
   Tests use a face rendered from the avatar itself, never a real person's photo.
7. **Size.** The person, its textures and the hairstyles load only with the 3D view; each hairstyle only when chosen;
   the face model only with Match my face. Everything can be stored for offline use.
8. `npm run check` at 100%, `e2e:pages`, `perf`, axe-clean in portrait and landscape.

## Decision
See [decisions](../decisions.md): "use real human body with real actual face and hair so its not creepy", "make it
customizable like sims, also show color picker with srgba option", "upload a face picture and match it … and have a
checker", "allow both male and female".
