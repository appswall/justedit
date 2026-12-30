#!/usr/bin/env python3
"""Re-encode big WebP pictures under a folder to fit the Yandex Games 100 MB archive limit.

    python3 scripts/yandex-compress.py <folder> [quality]

Needs Pillow (`pip install pillow`). Used by scripts/build-yandex.js on the copied stock photos; the source
files in the repository are not touched. A file is replaced only when the result is at least 10% smaller.
"""
import io
import os
import sys

try:
    from PIL import Image
except Exception as exc:  # noqa: BLE001
    sys.stderr.write('Pillow is not installed (%s). Run: pip install pillow\n' % exc)
    sys.exit(2)

MAX_SIDE = 1400
MIN_BYTES = 12000


def main():
    root = sys.argv[1]
    quality = int(sys.argv[2]) if len(sys.argv) > 2 else 72
    before = after = changed = 0
    for folder, _dirs, files in os.walk(root):
        for name in files:
            if not name.lower().endswith('.webp'):
                continue
            path = os.path.join(folder, name)
            size = os.path.getsize(path)
            if size < MIN_BYTES:
                before += size
                after += size
                continue
            before += size
            image = Image.open(path).convert('RGB')
            if max(image.size) > MAX_SIDE:
                image.thumbnail((MAX_SIDE, MAX_SIDE), Image.LANCZOS)
            out = io.BytesIO()
            image.save(out, 'WEBP', quality=quality, method=4)
            data = out.getvalue()
            if len(data) < size * 0.9:
                with open(path, 'wb') as handle:
                    handle.write(data)
                after += len(data)
                changed += 1
            else:
                after += size
    print('webp: %d files re-encoded, %.1f MB -> %.1f MB (%s)' % (
        changed, before / 1048576.0, after / 1048576.0, root))


if __name__ == '__main__':
    main()
