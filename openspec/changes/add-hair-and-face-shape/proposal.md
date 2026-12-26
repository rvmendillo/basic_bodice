## Why
The user asked for every possible hairstyle for women and men, and every face combination. They also shared a digital-human reference video (story 10.6).

## What Changes
- `scripts/avatar-extra.py` reuses the avatar build:
  - 65 MakeHuman hairstyles, 35 CC0 and 30 CC-BY 4.0, credited;
  - the 51 face changes beyond the 30 the photo fit uses (`face-extra.bin`);
  - the teeth and tongue (`mouth.bin`).
- Web and native:
  - every hairstyle in Customize;
  - a Face shape panel with all 81 face changes;
  - the teeth and tongue placed behind the lips, following the jaw.
  - On the web, hair gets an anisotropic sheen.

## Impact
- New assets, about 21 MB, downloaded when used or with Download everything.
- `avatar.bin` is unchanged.
