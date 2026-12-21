// The one voice encoding for the sealed notes: Opus 16 kbps mono, speech-tuned, in MP4 (.m4a, type audio/mp4).
// `-f mp4`: ffmpeg's default muxer for .m4a (ipod) has no Opus tag. Used by notes-book.mjs, notes-comic.mjs and notes-reencode.mjs, so every voice is made the same way.
import { execFileSync } from 'node:child_process';

/** ffmpeg arguments that turn `inFile` into the sealed voice format at `outFile`. */
export const VOICE_ARGS = (inFile, outFile) => ['-y', '-loglevel', 'error', '-i', inFile, '-ac', '1', '-codec:a', 'libopus', '-b:a', '16k',
  '-application', 'voip', '-movflags', '+faststart', '-f', 'mp4', outFile];

/** Encode one voice file (any format ffmpeg reads) to Opus 16 kbps mono MP4. */
export function encodeVoice(inFile, outFile) {
  execFileSync('ffmpeg', VOICE_ARGS(inFile, outFile));
}
