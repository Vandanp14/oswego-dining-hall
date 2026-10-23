# Builds web/icons/*.png: the fork-and-leaf mark from assets/favicon.png in white on the teal accent.
# Run: python3 -I scripts/make-icons.py  (needs Pillow)
import sys
from pathlib import Path
from PIL import Image

ROOT = Path(sys.argv[0]).resolve().parent.parent
TEAL = (0x08, 0x7A, 0x75, 255)

src = Image.open(ROOT / 'assets' / 'favicon.png').convert('RGBA')
mask = Image.new('L', src.size, 0)
# The mark is the green pixels; the dark tile and the leaf vein drop out.
mask.putdata([max(0, min(255, (g - r) * 3)) if a > 0 else 0 for r, g, b, a in src.getdata()])
mark = mask.crop(mask.getbbox())

def icon(size, share, name):
    out = Image.new('RGBA', (size, size), TEAL)
    w, h = mark.size
    scale = size * share / max(w, h)
    m = mark.resize((max(1, round(w * scale)), max(1, round(h * scale))), Image.LANCZOS)
    white = Image.new('RGBA', m.size, (255, 255, 255, 255))
    out.paste(white, ((size - m.size[0]) // 2, (size - m.size[1]) // 2), m)
    out.convert('RGB').save(ROOT / 'web' / 'icons' / name, optimize=True)

icon(180, 0.62, 'icon-180.png')
icon(192, 0.62, 'icon-192.png')
icon(512, 0.62, 'icon-512.png')
icon(512, 0.50, 'icon-maskable-512.png')
print('wrote web/icons')
