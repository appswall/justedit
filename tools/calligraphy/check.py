"""python check.py : is each built font sound and ready for the app? Exits 1 when something is wrong."""
import os, pathlib, subprocess, sys
from fontTools.ttLib import TTFont
HERE = pathlib.Path(__file__).resolve().parent
ref = HERE.parents[1] / 'assets/fonts/originals/razorquill/razorquill-400.woff2'
need = set(TTFont(ref).getBestCmap())
bad = 0
for d in sorted((HERE / 'dist').iterdir()):
    out = []
    for ext in ('ttf', 'woff2', 'woff'):
        p = d / (d.name + '-400.' + ext)
        r = subprocess.run([sys.executable, '-m', 'ots', str(p)], capture_output=True, text=True)
        if r.returncode:
            out.append('sanitizer rejects %s: %s' % (ext, (r.stdout + r.stderr)[:300]))
    f = TTFont(d / (d.name + '-400.ttf'))
    cm, gl = f.getBestCmap(), f['glyf']
    miss = need - set(cm)
    if miss:
        out.append('missing ' + ' '.join('U+%04X' % c for c in sorted(miss)))
    empty = [n for c, n in cm.items() if c not in (0x20, 0xA0) and gl[n].numberOfContours == 0]
    if empty:
        out.append('empty ' + ' '.join(empty))
    if max(len(gl[n].getCoordinates(gl)[0]) for n in f.getGlyphOrder()) > 1500:
        out.append('a glyph has more than 1500 points')
    hh = f['hhea']
    tall = [n for c, n in cm.items() if gl[n].numberOfContours and (gl[n].yMax > f['OS/2'].usWinAscent or -gl[n].yMin > f['OS/2'].usWinDescent)]
    if tall:
        out.append('outside the line box ' + ' '.join(tall))
    print('%-11s %d characters, line box %d/%d, ink %d/%d: %s' % (d.name, len(cm), hh.ascent, hh.descent, max(gl[n].yMax for n in cm.values() if gl[n].numberOfContours),
          min(gl[n].yMin for n in cm.values() if gl[n].numberOfContours), 'ok' if not out else '; '.join(out)))
    bad += len(out)
sys.exit(1 if bad else 0)
