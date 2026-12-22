# Story 10.5: The comic as an animated story

Status: done

## Story
As a reader of the class notes, I want the comic to tell a story with characters that move, so that following the notes feels like a story and not a list.

## Acceptance Criteria
1. An original storyline across the chapters: Mika, Tala's new student, has four weeks before the class showcase. Each chapter opens (its first page) and closes (its last page) with short story scenes; the steps stay the notes' own, by rule (numbers exact); Mika reacts after every third step.
2. Each chapter has a scene (atelier, cutting table, fitting room, night, showcase) shown behind the panels.
3. Animation: panels come in one by one; characters breathe and blink; the one speaking moves its mouth and arms and stays in view. No animation with Reduce Motion. No Web Audio routing (the voice keeps playing with the iPhone's silent switch on).
4. Sealed: the dialogue `{ scene, lines }` and the story source (`comic/story.json`) in notes/comic.enc.json; lines already voiced keep their clips, only new ones are spoken (Tala: ljspeech, Mika: ryan, Opus 16 kbps). Older sealed comics (a list) still read, with no scene.
