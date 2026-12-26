# Story 10.6: Every hairstyle and face change, teeth and tongue (web 1.48.0, native 1.8.0)

Status: in-review

## Acceptance criteria
1. Every MakeHuman hairstyle the community packs offer is converted:
   - 65 hairstyles: 35 CC0 and 30 CC-BY 4.0, credited. 5 are left out because their textures are damaged in the packs.
   - They are offered on either body, on the web and natively.
2. A Face shape panel offers all 81 face changes: the 30 the photo fit uses, and 51 more.
3. Teeth and a tongue sit behind the lips and follow the jaw shapes.
4. `avatar.bin` is unchanged (`scripts/avatar.py` reproduces it byte for byte), so matched faces and the goldens hold.

## Review Triage Log (inline adversarial and edge-case pass)
- **Patched:**
  - The native hair list was mangled by the generator, so the Swift did not compile until fixed.
  - The Pattern screen grew too tall and pushed the Draft picker off screen, which made the iOS UI tests fail. It is now compact: Labels and Grid moved into a Show menu.
  - The 3D look panel was squeezed under its bar by the longer hair list. The panel now keeps its height and the hair list scrolls.
  - The summary tap target was under 44 px.
  - The size budgets were raised, with reasons: app shell 330 KB, 3D person 13 MB.
- **Kept:**
  - Hair is drawn as cards with an anisotropic sheen. Strand hair (130k strands, as in the reference video) is an offline-render technique, too heavy for real time on a phone.
