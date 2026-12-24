"""Writes the three calligraphy fonts.   py -3.13 tools/calligraphy/build.py [slug ...]

Output, one folder each in tools/calligraphy/dist/<slug>/: <slug>-400.woff2, <slug>-400.woff, <slug>-400.ttf, family.json, LICENSE.
The folder has the same shape as assets/fonts/originals/<slug>/ so that it can be moved there when the fonts join the app.
"""
import importlib
import json
import math
import os
import sys
import unicodedata
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from fontTools.agl import UV2AGL
from fontTools.cu2qu import curve_to_quadratic
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from ink import SCALE, clip, curves, disc, union  # noqa: E402
from signs import ORDER, signs  # noqa: E402

UPM, U = 2000, 2.0                                       # drawn on 1000 units, stored on 2000 for finer hairlines
COVERAGE = (list(range(0x20, 0x7F)) + list(range(0xA0, 0x180)) +
            [0x218, 0x219, 0x21A, 0x21B, 0x237, 0x2C6, 0x2C7, 0x2D8, 0x2D9, 0x2DA, 0x2DB, 0x2DC, 0x2DD, 0x2013, 0x2014, 0x2018, 0x2019,
             0x201A, 0x201C, 0x201D, 0x201E, 0x2022, 0x2026, 0x2039, 0x203A, 0x2044, 0x20AC, 0x20B9, 0x2122, 0x2212])
MARK = {0x300: 'grave', 0x301: 'acute', 0x302: 'circumflex', 0x303: 'tilde', 0x304: 'macron', 0x306: 'breve', 0x307: 'dotaccent',
        0x308: 'dieresis', 0x30A: 'ring', 0x30B: 'hungarumlaut', 0x30C: 'caron', 0x327: 'cedilla', 0x328: 'ogonek', 0x326: 'commaaccent'}
SPACING = {0xA8: 'dieresis', 0xAF: 'macron', 0xB4: 'acute', 0xB8: 'cedilla', 0x60: 'grave', 0x2C6: 'circumflex', 0x2C7: 'caron', 0x2D8: 'breve',
           0x2D9: 'dotaccent', 0x2DA: 'ring', 0x2DB: 'ogonek', 0x2DC: 'tilde', 0x2DD: 'hungarumlaut'}
COMMA = set('ĢĶķĻļŅņŖŗģ')

FAMILIES = {
    'swanloop': dict(
        module='copperplate', family='Swanloop', genre='Copperplate script', category='script', ascent=1000, descent=-440, space=330,
        feel=['elegant', 'calm'], tags=['calligraphy', 'copperplate', 'script', 'pointed pen', 'wedding', 'cursive', 'flourish', 'invitation'],
        description='Pointed-pen copperplate with hairline joins and looping capitals.', sample='Happily Ever After',
        uses=['Wedding invitations', 'Certificates', 'Names and monograms']),
    'quillmere': dict(
        module='chancery', family='Quillmere', genre='Chancery italic', category='script', ascent=950, descent=-300, space=215,
        feel=['elegant', 'nostalgic'], tags=['calligraphy', 'chancery', 'italic', 'broad nib', 'swash', 'flourish', 'poetry', 'menu'],
        description='Broad-nib chancery italic with swash capitals. Type ~ after a letter for a flourish.', sample='The Quiet Garden',
        uses=['Quotes and poems', 'Menus', 'Book covers']),
    'ravenpsalm': dict(
        module='blackletter', family='Ravenpsalm', genre='Blackletter', category='script', ascent=950, descent=-300, space=190,
        feel=['nostalgic', 'bold'], tags=['calligraphy', 'blackletter', 'gothic', 'textura', 'fraktur', 'medieval', 'broad nib', 'diploma'],
        description='Hand-pulled blackletter: broken textura letters under round, hairline-lit capitals.', sample='Once Upon a Winter',
        uses=['Diplomas', 'Labels and beer', 'Album covers']),
}
LICENSE = """{family}
Copyright (c) 2026 JustEdit. All rights reserved.

Original work: every letter is a set of pen strokes written for this typeface in tools/calligraphy and inked by a simulated
nib. No outlines were copied, traced or measured from any existing font.

Made for use within JustEdit: you may use it in designs you make with JustEdit and in the files you export from it (images,
PDFs and prints), for personal and commercial work, without attribution. Redistributing the font files themselves, or using
them outside JustEdit, is not permitted while the owner decides on a public licence.
"""


class Glyph:
    __slots__ = ('paths', 'adv', 'top', 'parts')

    def __init__(self, paths=(), adv=0.0, top=0.0, parts=None):
        self.paths, self.adv, self.top, self.parts = list(paths), adv, top, parts


def nm(cp):
    return UV2AGL.get(cp, 'uni%04X' % cp)


def ink(pen, strokes):
    out = []
    for spec, o in strokes:
        o = dict(o)
        d = o.pop('dot', 0)
        if d:
            x, y = (float(v) for v in spec.split()[0].split(':')[0].split(','))
            out.append(clip(disc(pen.lean(complex(x, y)), d)))
        else:
            out += pen.ink(spec, **o)
    return union(out)


def pts(paths):
    return np.vstack([np.array(p, float) for p in paths]) / SCALE


def move(paths, dx, dy=0.0, s=1.0):
    a = np.array([dx, dy]) * SCALE
    return [np.rint(np.array(p, float) * s + a).astype(np.int64).tolist() for p in paths]


def upright(paths, k):
    p = pts(paths)
    return p[:, 0] - k * p[:, 1], p[:, 1]


def shift(strokes, dx):
    from signs import fit
    return [(fit(s, 1, 1, 0, dx), o) for s, o in strokes]


def rows(paths, k, ys):
    """Left and right edge of the ink at each height, slant taken out."""
    L, R = np.full(len(ys), np.inf), np.full(len(ys), -np.inf)
    for p in paths:
        a = np.array(p, float) / SCALE
        a = np.column_stack([a[:, 0] - k * a[:, 1], a[:, 1]])
        b = np.roll(a, -1, axis=0)
        for (x0, y0), (x1, y1) in zip(a, b):
            lo, hi = (y0, y1) if y0 < y1 else (y1, y0)
            i = np.flatnonzero((ys >= lo - 6) & (ys <= hi + 6))
            if len(i):
                t = np.clip((ys[i] - y0) / (y1 - y0), 0, 1) if y1 != y0 else np.zeros(len(i))
                x = x0 + t * (x1 - x0)
                mn, mx = (np.minimum(x0, x1), np.maximum(x0, x1)) if hi - lo < 12 else (x, x)
                L[i] = np.minimum(L[i], mn)
                R[i] = np.maximum(R[i], mx)
    return L, R


class Maker:
    def __init__(self, slug):
        self.slug, self.info = slug, FAMILIES[slug]
        self.m = importlib.import_module(self.info['module'])
        self.pen, self.k = self.m.PEN, self.m.PEN.k
        self.joined = self.info['module'] == 'copperplate'
        self.G, self.cmap, self.lc, self.uc = {}, {}, {}, []
        self.fea = []

    # -------------------------------------------------------------- small letters
    def small(self, c, start, end):
        """Strokes for any small letter that is not base + accent."""
        L, mod = lambda x, s=start, e=end: self.m.letter(x, s, e), self.info['module']
        X = self.m.XH
        last = {'copperplate': 340, 'chancery': 246, 'blackletter': 240}[mod]
        bar = lambda x0, x1, y, dy=16: [('%g,%g*.6 -- %g,%g*.6' % (x0, y, x1, y + dy), dict(press=.35))]
        if c in 'æœ':
            a, adv, top = L('a' if c == 'æ' else 'o', start, 'on')
            b, adv2, _ = L('e', 'hi' if c == 'œ' and self.joined else 'lo', end)
            dx = adv - {'copperplate': 0, 'chancery': 96 if c == 'æ' else 62, 'blackletter': 98 if c == 'æ' else 74}[mod]
            return a + shift(b, dx), dx + adv2, top + 120
        if c == 'ø':
            a, adv, top = L('o')
            x = {'copperplate': 152 if start != 'in' else 100, 'chancery': 148, 'blackletter': 157}[mod]
            w = 120 if self.joined else 150
            return a + [('%g,%g*.55 -- %g,%g*.55' % (x - w, -40, x + w, X + 40), dict(press=.12))], adv, top
        if c in 'đħŧł':
            a, adv, top = L({'đ': 'd', 'ħ': 'h', 'ŧ': 't', 'ł': 'l'}[c])
            s, y = {'copperplate': (100, 640), 'chancery': (62, 590), 'blackletter': (74, 640)}[mod]
            if c == 'đ':
                s = {'copperplate': 260 if start != 'in' else 208, 'chancery': 238, 'blackletter': 200}[mod]
            if c == 'ŧ':
                s, y = {'copperplate': 95, 'chancery': 78, 'blackletter': 74}[mod], X * .5
            if c == 'ł':
                return a + [('%g,%g*.6 -- %g,%g*.6' % (s - 80, X * .72, s + 90, X * .98), dict(press=.35))], adv, top
            return a + bar(s - 90, s + 105, y), adv, top
        if c == 'ß':
            A, lo = self.m.ASC, 0 if self.joined else 30
            y = lambda v: lo + v * (A - 40 - 2 * lo) / 690
            s = 95
            st = [('%g,%g:180 %g,%g:-90 -- %g,%g' % (s + 105, y(690), s, y(540), s, lo), dict(tail='cut')),
                  ('%g,%g:0 %g,%g:-90 %g,%g:195' % (s + 105, y(690), s + 200, y(560), s + 95, y(385)), {}),
                  ('%g,%g:0 %g,%g:-90 %g,%g:180 %g,%g:130' % (s + 95, y(385), s + 240, y(190), s + 130, y(0), s + 66, y(50)), {})]
            if self.joined:
                st.append(('0,170:67 %g,390:62' % s if start != 'hi' else '0,335:12 %g,390:62' % s, {}))
                st.append(('%g,%g:0 %g,170:67' % (s + 130, 0, s + 305), {}))
            return st, s + (305 if self.joined else 310), s + 100
        if c == 'ð':
            a, adv, top = L('o')
            x = {'copperplate': 152 if start != 'in' else 100, 'chancery': 148, 'blackletter': 157}[mod]
            return a + [('%g,%g:-30 %g,%g:-90 %g,%g:-100' % (x - 60, X + 260, x + 96, X * .75, x + 80, X * .35), {}),
                        ('%g,%g*.5 -- %g,%g*.5' % (x - 70, X + 90, x + 100, X + 190), dict(press=.12))], adv, top
        if c == 'þ':
            a, adv, top = L('p')
            s = {'copperplate': 95, 'chancery': 62, 'blackletter': 74}[mod]
            return a + [('%g,%g -- %g,%g' % (s, self.m.ASC - 50, s, X * .5), dict(head='cut'))], adv, top
        if c == 'µ':
            a, adv, top = L('u')
            s = {'copperplate': 95, 'chancery': 62, 'blackletter': 74}[mod]
            return a + [('%g,%g -- %g,%g' % (s, X * .5, s, -190), dict(tail='cut'))], adv, top
        if c == 'ŋ':
            a, adv, top = L('n', start, 'on')
            return a + [('%g,%g -- %g,-60 %g,-200:180 %g,-150:120*.5' % (last, X * .5, last, last - 90, last - 180), {})], adv, top
        return L(c)

    def lowercase(self):
        starts = ('lo', 'hi', 'in') if self.joined else ('',)
        singles = [chr(x) for x in range(97, 123)] + list('ıȷæœøđħŧłßðþµŋĸſ')
        for c in singles:
            base = nm(ord(c))
            self.cmap[ord(c)] = base
            self.lc[base] = c
            for s in starts:
                for e in ('on', 'fin'):
                    if e == 'fin' and not self.has_fin(c):
                        continue
                    st, adv, top = self.small(c, s, e)
                    name = base + ('' if s in ('', 'lo') else '.' + s) + ('.fin' if e == 'fin' else '')
                    self.G[name] = Glyph(ink(self.pen, st), adv, top)

    def has_fin(self, c):
        if self.joined:
            return c not in 'ß'
        if self.info['module'] == 'chancery':
            return c in self.m.FLOURISH or c in 'ıæœħŧł'
        return False

    # -------------------------------------------------------------- capitals
    def capitals(self):
        mod = self.info['module']
        for c in 'ABCDEFGHIJKLMNOPQRSTUVWXYZÆŒØĐÐĦŦŁÞŊ':
            for plain in ((False, True) if mod == 'chancery' else (False,)):
                st = self.big(c, plain)
                name = nm(ord(c)) + ('.plain' if plain else '')
                p = ink(self.pen, st)
                if mod == 'chancery':
                    # a swash hangs out over its neighbours: space from the plain letter
                    q = ink(self.pen, self.big(c, True))
                    x, y = upright(q, self.k)
                    left = min(x.min() - (30 if plain else 20), upright(p, self.k)[0].min() + 120)
                    adv = x.max() - left + 30
                    p = move(p, -left)
                else:
                    x, y = upright(p, self.k)
                    zone = (y > -20) & (y < self.m.XH + 40)
                    left = x.min() - 24
                    if mod == 'copperplate':
                        run = c in 'ACEGHJKLMRUXYZÆŒ'    # these end in a stroke that joins the next letter
                        adv = x[zone].max() - left + (-7 if run else 0)
                    else:
                        adv = x.max() - left + 26 if c not in 'FT' else x[zone].max() - left + 60
                    p = move(p, -left)
                g = Glyph(p, adv)
                x, y = upright(p, self.k)
                t = y > self.m.CAP * .72
                g.top = (x[t].min() + x[t].max()) / 2 if mod != 'chancery' or plain else None
                self.G[name] = g
                if not plain:
                    self.cmap[ord(c)] = name
                    self.uc.append(name)
            if mod == 'chancery':
                n = nm(ord(c))
                self.G[n].top = self.G[n + '.plain'].top + self.G[n].adv - self.G[n + '.plain'].adv

    def big(self, c, plain):
        mod = self.info['module']
        get = (lambda x: self.m.cap(x, plain)[0]) if mod == 'chancery' else (lambda x: self.m.CAPS[x])
        C = self.m.CAP
        if c in 'ÆŒ':
            dx = {'copperplate': (330, 330), 'chancery': (300, 370), 'blackletter': (300, 380)}[mod][c == 'Œ']
            e = self.m.cap('E', True)[0] if mod == 'chancery' else get('E')
            return get('A' if c == 'Æ' else 'O') + shift(e, dx)
        if c == 'Ø':
            return get('O') + [('60,-30*.5 -- %g,%g*.5' % (540, C + 30), dict(press=.12))]
        if c in 'ĐÐ':
            x = {'copperplate': 270, 'chancery': 110, 'blackletter': 170}[mod]
            return get('D') + [('%g,%g*.6 -- %g,%g*.6' % (x - 110, C * .48, x + 130, C * .48 + 14), dict(press=.35))]
        if c == 'Ħ':
            return get('H') + [('40,%g*.6 -- 540,%g*.6' % (C * .72, C * .72 + 12), dict(press=.35))]
        if c == 'Ŧ':
            x = {'copperplate': 330, 'chancery': 230, 'blackletter': 230}[mod]
            return get('T') + [('%g,%g*.6 -- %g,%g*.6' % (x - 120, C * .4, x + 130, C * .4 + 12), dict(press=.35))]
        if c == 'Ł':
            x = {'copperplate': 226, 'chancery': 112, 'blackletter': 150}[mod]
            return get('L') + [('%g,%g*.6 -- %g,%g*.6' % (x - 100, C * .36, x + 130, C * .58), dict(press=.35))]
        if c == 'Þ':
            x = {'copperplate': 392, 'chancery': 110, 'blackletter': 216}[mod]
            return get('I') + [('%g,%g:20 %g,%g:-90 %g,%g:190' % (x, C * .68, x + 230, C * .48, x - 6, C * .24), {})]
        if c == 'Ŋ':
            x = {'copperplate': 410, 'chancery': 460, 'blackletter': 420}[mod]
            if mod == 'copperplate':
                return get('N') + [('%g,10:-80*.8 %g,-170:190 %g,-130:110*0' % (x, x - 110, x - 190), {})]
            return get('N') + [('%g,140 -- %g,-60 %g,-180:182 %g,-130:120*.5' % (x, x, x - 110, x - 200), {})]
        return get(c)

    # -------------------------------------------------------------- everything else
    def others(self):
        out, marks, lo = signs(self.m)
        sb = {'copperplate': 34, 'chancery': 42, 'blackletter': 40}[self.info['module']]
        cps = {n: cp for cp, n in ((cp, nm(cp)) for cp in COVERAGE)}
        cps.update({'periodcentered': 0xB7, 'mu': 0xB5, 'uni20B9': 0x20B9, 'macron': 0xAF, 'fraction': 0x2044, 'Euro': 0x20AC, 'minus': 0x2212, 'hyphen': 0x2D})

        def put(name, paths, s=sb, adv=None):
            x, _ = upright(paths, self.k)
            w = x.max() - x.min()
            a = adv or w + 2 * s
            self.G[name] = Glyph(move(paths, (a - w) / 2 - x.min()), a)
            if name in cps:
                self.cmap[cps[name]] = name
        figs = {n: ink(self.pen, out.pop(n)) for n in ORDER}
        fw = max(np.ptp(upright(p, self.k)[0]) for p in figs.values()) + 1.3 * sb
        for n, p in figs.items():
            put(n, p, adv=fw)
        for n, st in out.items():
            put(n, ink(self.pen, st), sb * (.5 if n in ('fraction', 'slash') else 1))
        self.G['space'] = Glyph([], self.info['space'])
        self.cmap[0x20] = 'space'
        self.cmap[0xA0] = 'space'
        self.cmap[0xAD] = 'hyphen'
        # turned signs
        for n, src, cp, dy in (('exclamdown', 'exclam', 0xA1, self.m.XH), ('questiondown', 'question', 0xBF, self.m.XH),
                               ('quoteleft', 'quoteright', 0x2018, None), ('quotedblleft', 'quotedblright', 0x201C, None)):
            p = pts(self.G[src].paths)
            y = p[:, 1].min() + p[:, 1].max() if dy is None else dy
            put(n, [np.rint(-np.array(q, float) + np.array([0, y * SCALE])).astype(np.int64).tolist() for q in self.G[src].paths])
            self.cmap[cp] = n
        # small copies

        def small(src, s, y, x=0.0):
            return move(self.G[src].paths, x + self.k * (y - 0), y, s)

        for n, src, cp in (('onesuperior', 'one', 0xB9), ('twosuperior', 'two', 0xB2), ('threesuperior', 'three', 0xB3), ('ordfeminine', 'a', 0xAA), ('ordmasculine', 'o', 0xBA)):
            put(n, small(src, .55, self.m.CAP * .45), sb * .7)
            self.cmap[cp] = n
        for n, a, b, cp in (('onequarter', 'one', 'four', 0xBC), ('onehalf', 'one', 'two', 0xBD), ('threequarters', 'three', 'four', 0xBE)):
            w = fw * .55
            fr = self.G['fraction']
            put(n, small(a, .55, self.m.CAP * .45) + move(fr.paths, w - 60) + small(b, .55, 0, w + fr.adv - 120), sb * .6)
            self.cmap[cp] = n
        cs = self.m.cap('C', True)[0] if self.info['module'] == 'chancery' else self.m.CAPS['C']
        rs = self.m.cap('R', True)[0] if self.info['module'] == 'chancery' else self.m.CAPS['R']
        lw = '*.32' if not self.joined else ''
        ring = '340,690:180%s 20,340:-90%s 340,-10:0%s 660,340:90%s 340,690:180%s' % ((lw,) * 5)
        for n, st, cp in (('copyright', cs, 0xA9), ('registered', rs, 0xAE)):
            p = ink(self.pen, st)
            x, y = upright(p, self.k)
            s = 370 / max(np.ptp(x), np.ptp(y))
            cx, cy = (x.min() + x.max()) / 2, (y.min() + y.max()) / 2
            R = ink(self.pen, [(ring, {})])
            p = move(p, 340 - cx * s + self.k * (340 - cy * s), 340 - cy * s, s)
            put(n, R + p)
            self.cmap[cp] = n
        T = [('0,660*.55 -- 230,660*.55', dict(press=.5)), ('115,660*.55 -- 115,390*.55', {}), ('290,390*.55 -- 310,660*.55 -- 400,470*.55 -- 490,660*.55 -- 510,390*.55', dict(press=.5))]
        put('trademark', ink(self.pen, T))
        self.cmap[0x2122] = 'trademark'
        # accents
        for n, st in marks.items():
            self.G[n] = Glyph(ink(self.pen, st), 0)
        for cp, kind in SPACING.items():
            p = self.G[kind + 'comb'].paths
            put(nm(cp) if cp != 0xAF else 'macron', p)
            self.cmap[cp] = nm(cp) if cp != 0xAF else 'macron'

    def accents(self):
        m, k = self.m, self.k
        for cp in COVERAGE:
            if cp in self.cmap:
                continue
            ch, name = chr(cp), nm(cp)
            d = unicodedata.decomposition(ch).split()
            if cp in (0x132, 0x133, 0x13F, 0x140, 0x149):
                a, b = {0x132: ('I', 'J'), 0x133: ('i', 'j'), 0x13F: ('L', 'periodcentered'), 0x140: ('l', 'periodcentered'), 0x149: ('quoteright', 'n')}[cp]
                ga, gb = self.G[a], self.G[b]
                self.G[name] = Glyph([], ga.adv + gb.adv, parts=[(a, 0, 0), (b, ga.adv, 0)])
                self.cmap[cp] = name
                continue
            if len(d) != 2:
                raise SystemExit('nothing draws U+%04X %s' % (cp, name))
            b, kind = chr(int(d[0], 16)), MARK[int(d[1], 16)]
            if ch in COMMA:
                kind = 'commaturned' if ch == 'ģ' else 'commaaccent'
            if ch in 'ďľťĽ':
                kind = 'caronalt'
            low = kind in ('cedilla', 'ogonek', 'commaaccent')
            root = nm(ord(b))
            if b in 'ij' and not low:
                root = nm(ord({'i': 'ı', 'j': 'ȷ'}[b]))
            for g in [n for n in self.G if n == root or n.startswith(root + '.')]:
                G = self.G[g]
                suffix = g[len(root):]
                x, y = upright(G.paths, k)
                if low:
                    z = y < 60
                    if kind == 'ogonek':
                        z2 = (y < 40) & (y > -20)
                        dx = x[z2].max() - (95 if not self.joined else 70) if '.fin' not in g else G.top + 60
                    else:
                        dx = min((x[z].min() + x[z].max()) / 2, G.top + 60) if z.any() else G.top
                    dy = 0 if not (kind == 'commaaccent' and y.min() < -100) else -60
                elif kind == 'caronalt':
                    s = y > m.XH + 60
                    dx, dy = x[s].max() + (46 if b != 'L' else 70), 0
                    if b == 't':
                        dy = -90
                else:
                    dx = G.top
                    dy = m.CAP - m.XH if b.isupper() else (max(0, y.max() - m.XH - 10) if b in 'hl' else 0)
                    if b in 'hl':
                        t = y > m.ASC - 140
                        dx = (x[t].min() + x[t].max()) / 2
                self.G[name + suffix] = Glyph([], G.adv, G.top, parts=[(g, 0, 0), (kind + 'comb', dx + k * dy, dy)])
            self.cmap[cp] = name
            if b.isupper():
                self.uc.append(name)
            else:
                self.lc[name] = b

    # -------------------------------------------------------------- spacing between particular neighbours
    def flat(self, g):
        if g.parts:
            return self.G[g.parts[0][0]].paths
        return g.paths

    def kerning(self):
        mod = self.info['module']
        ys = np.arange(-180, self.m.CAP, 14.0)
        punct = ['period', 'comma', 'colon', 'semicolon', 'exclam', 'question', 'quoteright', 'quotedblright', 'hyphen', 'parenright', 'quoteleft', 'quotedblleft', 'parenleft']
        lows = [n for n in self.lc if not self.G[n].parts and n not in ('dotlessi', 'uni0237')]
        caps = [n for n in self.uc if not self.G[n].parts]
        if mod == 'chancery':
            caps += [n + '.plain' for n in caps]
        quote = {'quoteright', 'quoteleft', 'quotedblright', 'quotedblleft'}
        near, far = {'copperplate': (4, 40), 'chancery': (24, 44), 'blackletter': (22, 40)}[mod]
        R = {n: rows(self.flat(self.G[n]), self.k, ys) for n in lows + caps + punct}
        pairs = {}
        for a in lows + caps + punct:
            for b in lows + caps + punct:
                if a in punct and b in punct:
                    continue
                if self.joined and a in lows and b in lows:
                    continue                             # joined letters keep their distance exactly
                if self.joined and a in caps and b in lows and self.lc[b] not in 'bfhkl' and a[0] not in 'BDFIJNOPQSTVWÞÐ':
                    continue
                gap = R[b][0] + self.G[a].adv - R[a][1]
                ok = np.isfinite(gap)
                if mod == 'chancery' and (a in caps or b in caps) and not (a.endswith('.plain') or b.endswith('.plain')):
                    ok &= (ys > (0 if a in caps else -400))
                if not ok.any():
                    continue
                g = gap[ok].min()
                n0 = 30 if self.joined and (a in quote or b in quote) else near
                k = n0 - g if g < n0 else max(far, n0) - g if g > max(far, n0) else 0
                k = max(-90 if a in caps or b in punct or a in punct else -46, min(k, 150))
                if abs(k) >= 6:
                    pairs[a, b] = int(round(k * U))
        fam = {n: [n] for n in lows + caps + punct}
        for n, g in self.G.items():
            root = g.parts[0][0] if g.parts else n
            stem = root.split('.')[0] if not root.endswith('.plain') else root
            stem = {'dotlessi': 'i', 'dotlessj': 'j', 'uni0237': 'j'}.get(stem, stem)
            if stem in fam and n not in fam[stem]:
                fam[stem].append(n)
        gone = {}                                       # one glyph, one class
        for s, l in fam.items():
            fam[s] = [n for n in l if gone.setdefault(n, s) == s]
        L, B = sorted({a for a, _ in pairs}), sorted({b for _, b in pairs})
        out = []
        for a in L:
            out.append('@L_%s = [%s];' % (a.replace('.', '_'), ' '.join(n for n in fam[a] if not n.endswith('.fin')) or a))
        for b in B:
            out.append('@R_%s = [%s];' % (b.replace('.', '_'), ' '.join(fam[b])))
        out.append('feature kern {')
        for (a, b), k in sorted(pairs.items()):
            out.append('  pos @L_%s @R_%s %d;' % (a.replace('.', '_'), b.replace('.', '_'), k))
        out.append('} kern;')
        self.fea += out
        return len(pairs)

    def joins(self):
        """calt: which form of a letter is written where."""
        g, lc = self.G, [n for n in self.lc if n in self.G]
        cls = lambda ns: '[' + ' '.join(ns) + ']'
        every = [n for n in g if n.split('.')[0] in self.lc]
        caps = [n for n in g if n.split('.')[0] in self.uc]
        stop = ['period', 'comma', 'colon', 'semicolon', 'exclam', 'question', 'quoteright', 'quotedblright', 'quotesingle', 'quotedbl', 'hyphen', 'parenright', 'slash', 'guillemotright', 'guilsinglright',
                'quoteleft', 'quotedblleft', 'bracketright', 'braceright', 'endash', 'emdash', 'ellipsis', 'underscore']
        out = []
        if self.joined:
            high = [n for n in every if self.lc[n.split('.')[0]] in 'bovwø' and not n.endswith('.fin')]
            out += ['@LO = %s;' % cls(lc), '@HI = %s;' % cls(n + '.hi' for n in lc), '@IN = %s;' % cls(n + '.in' for n in lc),
                    '@HIGH = %s;' % cls(high), '@BEFORE = %s;' % cls(every + caps + ['quoteright', 'quotesingle'])]
        fin = [n for n in every if n + '.fin' in g]
        plain = [n for n in self.uc if n + '.plain' in g]
        if fin:
            out += ['@ON = %s;' % cls(fin), '@FIN = %s;' % cls(n + '.fin' for n in fin), '@AFTER = %s;' % cls(every + caps + stop + ORDER)]
        if plain:
            out += ['@CAP = %s;' % cls(plain), '@PLAIN = %s;' % cls(n + '.plain' for n in plain)]
        if not (fin or plain or self.joined):
            return
        out.append('feature calt {')
        if self.joined:
            out += ['  lookup high { sub @HIGH @LO\' by @HI; } high;',
                    '  lookup first { ignore sub @BEFORE @LO\'; sub @LO\' by @IN; } first;']
        if plain:
            out += ['  lookup capsa { sub @CAP\' @CAP by @PLAIN; } capsa;', '  lookup capsb { sub @PLAIN @CAP\' by @PLAIN; } capsb;']
        if fin and self.joined:
            out += ['  lookup last { ignore sub @ON\' @AFTER; sub @ON\' by @FIN; } last;']
        if fin and not self.joined:
            # The trailing flourish is asked for, by typing ~ after a letter: canvas text is shaped one word at a time, so a
            # font cannot tell the last word of a line from any other, and a flourish after every word reads as a dash.
            out += ['  lookup trail {'] + ['    sub %s asciitilde by %s.fin;' % (n, n) for n in fin] + ['  } trail;']
        out.append('} calt;')
        if fin and not self.joined:
            out.append('feature swsh { sub @ON by @FIN; } swsh;')
        self.fea = out + self.fea

    # -------------------------------------------------------------- file
    def outline(self, paths):
        pen = TTGlyphPen(None)
        for path in paths:
            seg = curves(path)
            q = []
            for s in seg:
                if s[0] == 'L':
                    q.append([s[2]])
                else:
                    pts_ = curve_to_quadratic([(z.real * U, z.imag * U) for z in s[1:]], .7)
                    q.append([complex(*p) / U for p in pts_[1:]])
            P = [[(int(round(z.real * U)), int(round(z.imag * U))) for z in s] for s in q]
            P = [s for s in P]
            if len(P) < 2:
                continue
            start = P[-1][-1]
            # TrueType fills clockwise: walk the contour backwards
            flat, here = [], start
            for s in P:
                flat.append((here, s))
                here = s[-1]
            pen.moveTo(start)
            for a, s in reversed(flat):
                off = s[:-1][::-1]
                if off:
                    pen.qCurveTo(*off, a)
                elif a != s[-1]:
                    pen.lineTo(a)
            pen.closePath()
        return pen.glyph()

    def write(self, out):
        G, info = self.G, self.info
        order = ['.notdef', 'space'] + [n for n in G if n != 'space' and not G[n].parts] + [n for n in G if G[n].parts]
        fb = FontBuilder(UPM, isTTF=True)
        fb.setupGlyphOrder(order)
        fb.setupCharacterMap({cp: n for cp, n in self.cmap.items()})
        gl, adv = {}, {}
        pen = TTGlyphPen(None)
        C = int(self.m.CAP * U)
        for box in ([(100, 0), (100, C), (900, C), (900, 0)], [(180, 80), (820, 80), (820, C - 80), (180, C - 80)]):
            pen.moveTo(box[0])
            for p in box[1:]:
                pen.lineTo(p)
            pen.closePath()
        gl['.notdef'], adv['.notdef'] = pen.glyph(), 1000
        for n in order[1:]:
            g = G[n]
            if g.parts:
                pen = TTGlyphPen(gl)
                for src, dx, dy in g.parts:
                    pen.addComponent(src, (1, 0, 0, 1, int(round(dx * U)), int(round(dy * U))))
                gl[n] = pen.glyph()
            else:
                gl[n] = self.outline(g.paths)
            adv[n] = max(0, int(round(g.adv * U)))
        fb.setupGlyf(gl)
        tab = fb.font['glyf']
        hm = {}
        for n in order:
            tab[n].recalcBounds(tab)
            hm[n] = (adv[n], getattr(tab[n], 'xMin', 0) or 0)
        fb.setupHorizontalMetrics(hm)
        a, d = int(info['ascent'] * U), int(info['descent'] * U)
        ymax = max(getattr(tab[n], 'yMax', 0) or 0 for n in order)
        ymin = min(getattr(tab[n], 'yMin', 0) or 0 for n in order)
        fb.setupHorizontalHeader(ascent=a, descent=d, lineGap=0)
        fam = info['family']
        fb.setupNameTable({'familyName': fam, 'styleName': 'Regular', 'copyright': '© 2026 JustEdit. All rights reserved.', 'uniqueFontIdentifier': '1.000;%s-Regular;JustEdit' % fam,
                           'fullName': fam + ' Regular', 'version': 'Version 1.000', 'psName': fam + '-Regular', 'manufacturer': 'JustEdit', 'designer': 'JustEdit',
                           'description': info['description'], 'licenseDescription': 'Bundled for use within JustEdit designs and exports. See LICENSE.'})
        fb.setupOS2(version=4, usWeightClass=400, usWidthClass=5, fsType=0, achVendID='LOCE', sTypoAscender=a, sTypoDescender=d, sTypoLineGap=0,
                    usWinAscent=max(a, ymax), usWinDescent=max(-d, -ymin), sxHeight=int(self.m.XH * U), sCapHeight=C, fsSelection=(1 << 6) | (1 << 7),
                    ulUnicodeRange1=7, ulCodePageRange1=3, usMaxContext=3)
        fb.setupPost(italicAngle=-float(self.m.SLANT), underlinePosition=-240, underlineThickness=90)
        fb.font['head'].fontRevision = 1.0
        text = 'languagesystem DFLT dflt;\nlanguagesystem latn dflt;\n' + '\n'.join(self.fea)
        addOpenTypeFeaturesFromString(fb.font, text)
        os.makedirs(out, exist_ok=True)
        base = os.path.join(out, self.slug + '-400')
        fb.save(base + '.ttf')
        for fl in ('woff2', 'woff'):
            f = TTFont(base + '.ttf')
            f.flavor = fl
            f.save(base + '.' + fl)
        return len(order)


def make(slug):
    k = Maker(slug)
    k.lowercase()
    k.capitals()
    k.others()
    k.accents()
    pairs = k.kerning()
    k.joins()
    out = os.path.join(HERE, 'dist', slug)
    n = k.write(out)
    i = k.info
    size = {f: os.path.getsize(os.path.join(out, '%s-400.%s' % (slug, f))) for f in ('woff2', 'woff')}
    path = 'assets/fonts/originals/%s/%s-400.' % (slug, slug)
    meta = dict(family=i['family'], slug=slug, source='justedit', version='1.000', intent='calligraphy', collection='calligraphy', genre=i['genre'], feel=i['feel'], tags=i['tags'],
                categories=['Script', 'Calligraphy'], description=i['description'], sample=i['sample'], uses=i['uses'], category=i['category'], weights=[400], italic=False,
                styles={'400': 'Regular'}, license='JustEdit-Proprietary (pending owner decision)', files={'400': {'woff2': path + 'woff2', 'woff': path + 'woff'}}, bytes={'400': size},
                metrics=dict(unitsPerEm=UPM, ascender=int(i['ascent'] * U), descender=int(i['descent'] * U), lineGap=0, capHeight=int(k.m.CAP * U), xHeight=int(k.m.XH * U)),
                glyphs=n, kerningPairs={'400': pairs}, built='tools/calligraphy/build.py')
    with open(os.path.join(out, 'family.json'), 'w', encoding='utf-8', newline='\n') as fh:
        json.dump(meta, fh, indent=1, ensure_ascii=False)
        fh.write('\n')
    with open(os.path.join(out, 'LICENSE'), 'w', encoding='utf-8', newline='\n') as fh:
        fh.write(LICENSE.format(family=i['family']))
    return '%-12s %4d glyphs %5d pairs  woff2 %6d  woff %6d' % (slug, n, pairs, size['woff2'], size['woff'])


if __name__ == '__main__':
    want = sys.argv[1:] or list(FAMILIES)
    with ProcessPoolExecutor(3) as ex:
        for line in ex.map(make, want):
            print(line)
