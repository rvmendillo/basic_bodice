#!/usr/bin/env python3
"""Shrink class-note photos before sealing them (scripts/notes-vault.mjs): as small as possible, still easy to read.

Usage: python3 scripts/notes-compress.py <in-dir> <out-dir> [--max 1400] [--quality 50]

- jpg, jpeg, png, webp: resized so the long side is at most --max pixels (never enlarged), saved as lossy WebP
  (--quality 0-100, method 6, the slowest and smallest). 1400 px at quality 50 keeps handwriting and small book print
  readable at about a quarter of a phone photo's size.
- md (typed notes) is copied as it is. Anything else is listed and left out. Hidden files are skipped.
- <out-dir> must be empty, and outside the repository or inside notes-private/ or notes-small/ (git ignores both): plain notes never
  land where they could be committed. Needs Pillow (pip install pillow).
"""
import argparse, io, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PHOTOS = ('.jpg', '.jpeg', '.png', '.webp')


def fail(msg):
    print(msg, file=sys.stderr)
    sys.exit(1)


def allowed(out):
    rel = os.path.relpath(os.path.abspath(out), ROOT)
    top = rel.split(os.sep)[0]
    return top == '..' or os.path.isabs(rel) or top in ('notes-private', 'notes-small')


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('src'); ap.add_argument('out')
    ap.add_argument('--max', type=int, default=1400); ap.add_argument('--quality', type=int, default=50)
    a = ap.parse_args()
    try:
        from PIL import Image
    except ImportError:
        fail('Needs Pillow: pip install pillow')
    if not allowed(a.out):
        fail(f'Write the plain files outside the repository or into notes-private/ (git ignores it), not {a.out}.')
    if os.path.isdir(a.out) and os.listdir(a.out):
        fail(f'Use an empty folder: {a.out} already has files.')
    if not 100 <= a.max <= 10000 or not 0 <= a.quality <= 100:
        fail('--max must be 100-10000 and --quality 0-100.')
    try:
        names = sorted(n for n in os.listdir(a.src) if not n.startswith('.'))
    except OSError as e:
        fail(f'Cannot read the folder {a.src}: {e}')
    os.makedirs(a.out, exist_ok=True)
    before = after = 0
    skipped = []
    for n in names:
        path = os.path.join(a.src, n)
        if not os.path.isfile(path):
            skipped.append(f'{n} (not a file)'); continue
        stem, ext = os.path.splitext(n)
        data = open(path, 'rb').read()
        if ext.lower() == '.md':
            out_name, out = n, data
        elif ext.lower() in PHOTOS:
            im = Image.open(io.BytesIO(data))
            im = im.convert('RGBA' if im.mode in ('RGBA', 'LA', 'P') and 'transparency' in im.info or im.mode == 'RGBA' else 'RGB')
            im.thumbnail((a.max, a.max), Image.LANCZOS)
            buf = io.BytesIO(); im.save(buf, 'WEBP', quality=a.quality, method=6)
            out_name, out = stem + '.webp', buf.getvalue()
        else:
            skipped.append(n); continue
        with open(os.path.join(a.out, out_name), 'wb') as f:
            f.write(out)
        before += len(data); after += len(out)
        print(f'{n}: {len(data) // 1024} KB -> {out_name}: {len(out) // 1024} KB')
    if skipped:
        print('Skipped: ' + ', '.join(skipped), file=sys.stderr)
    if not before:
        fail(f'No jpg, png, webp or md files in {a.src}.')
    print(f'Total: {before // 1024} KB -> {after // 1024} KB ({100 * after // before}%).')


if __name__ == '__main__':
    main()
