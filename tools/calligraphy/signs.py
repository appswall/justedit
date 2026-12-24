"""Figures, punctuation, signs and accents, written with whichever pen the font holds.

Drawn once on a common frame (figures 0..660 high) and fitted to each hand's own heights.
"""
import re
from ink import Pointed

FIG = {
    'zero': ['200,660:180 40,330:-90 200,0:0 360,330:90 200,660:180'],
    'one': ['80,520 -- 210,655 -- 210,0'],
    'two': ['52,510:85 195,660:0 332,490:-90 45,4:228 -- 180,22:-4 290,0:-4 372,64:56'],
    'three': ['58,560:58 190,660:0 318,510:-90 170,362:186', '170,362:0 350,180:-90 180,0:180 36,100:104'],
    'four': ['240,660 -- 36,196 -- 384,196', '284,420 -- 284,0'],
    'five': ['122,650 -- 92,350 200,410:0 344,210:-90 170,0:180 34,92:106', '122,650 -- 250,640 340,672:28'],
    'six': ['322,640:186 52,230:-88 200,0:0 344,200:90 210,392:180 66,250:-112'],
    'seven': ['46,560:75 -- 78,646 -- 356,646 -- 160,0'],
    'eight': ['322,535:90 200,660:180 82,520:-90 200,350:-34 344,160:-90 200,0:180 56,160:90 200,345:34 322,535:90'],
    'nine': ['78,20:6 348,430:92 200,660:180 56,460:-90 190,268:0 334,410:68'],
}
ORDER = 'zero one two three four five six seven eight nine'.split()


def fit(spec, sx, sy, oy, ox=0):
    def f(m):
        return '%g,%g' % (float(m.group(1)) * sx + ox, float(m.group(2)) * sy + oy)
    return ' '.join(re.sub(r'^(-?[\d.]+),(-?[\d.]+)', f, t) for t in spec.split())


def signs(m):
    """-> {name: (strokes, sidebearing factor)}, marks {name: strokes}"""
    pen, X, C = m.PEN, m.XH, m.CAP
    pointed = isinstance(pen, Pointed)
    lo = 0 if pointed else round(pen.length * 0.5 * __import__('math').sin(__import__('math').radians(pen.angle)))
    even = dict(press=.42) if pointed else {}
    r = pen.stem * (.56 if pointed else .5)

    def S(spec, **k):
        return (spec, dict(even, **k) if k.pop('even', True) else k)

    def line(*p, w=1, **k):
        return S(' -- '.join('%g,%g*%g' % (a, b, w) for a, b in p), **k)

    def dot(x, y, s=1.0):
        if pointed:
            return ('%g,%g' % (x, y), dict(dot=r * s))
        q = pen.length * .23 * s
        return ('%g,%g*%g -- %g,%g*%g' % (x - q, y + q * 1.05, min(1, s), x + q, y - q * 1.05, min(1, s)), {})

    def comma(x, y, s=1.0):
        if pointed:
            return ('%g,%g:-60*0 %g,%g:-105*0.6 %g,%g:-130*0' % (x, y, x + 12 * s, y - 40 * s, x - 34 * s, y - 118 * s), dict(ball0=r * .95 * s))
        q = pen.length * .23 * s
        return ('%g,%g*%g -- %g,%g*%g -- %g,%g*.25' % (x - q, y + q * 1.05, s, x + q, y - q * 1.05, s, x - q * 1.6, y - q * 1.05 - 82 * s), {})

    H = C * .93
    k = (H - 2 * lo) / 660
    out = {}
    for n, st in FIG.items():
        out[n] = [(fit(s, .92 if pointed else 1, k, lo), dict(w=1.0)) for s in st]
    b = lo if not pointed else r
    mid, T = X * .5, C - lo
    sm = .5                                               # light pen for busy signs
    Y = lambda v: lo + v * k
    G = lambda s, **o: (fit(s, .92 if pointed else 1, k, lo), o)
    D = -C * .22 + lo
    q1, q2 = C - r - 10, C - r - 150
    par = '170,%g:225 40,%g:-90 170,%g:-45' % (T + 20, (T + D) / 2, D)
    rap = '30,%g:-45 160,%g:-90 30,%g:225' % (T + 20, (T + D) / 2, D)
    out.update({
        'period': [dot(0, b)], 'comma': [comma(0, b)], 'colon': [dot(0, b), dot(0, X - b - 30)], 'semicolon': [comma(0, b), dot(0, X - b - 30)],
        'ellipsis': [dot(0, b), dot(170, b), dot(340, b)], 'periodcentered': [dot(0, mid)], 'bullet': [dot(0, mid, 1.55 if pointed else 1.7)],
        'exclam': [('60,%g:-95 40,%g:-92*.55' % (T, 190 if not pointed else 170), {}) if not pointed else ('60,%g:-92*1.5 40,170:-92*.5' % C, dict(head='')), dot(34, b)],
        'question': [('30,%g:85 150,%g:0 270,%g:-90 140,%g:-120 130,%g:-90' % (T - 130, T, T - 150, T - 350, 185), {}), dot(120, b)],
        'quotesingle': [('20,%g*.9 -- 10,%g*.4' % (T, T - 150), dict(press=.9))],
        'quotedbl': [('20,%g*.9 -- 10,%g*.4' % (T, T - 150), dict(press=.9)), ('140,%g*.9 -- 130,%g*.4' % (T, T - 150), dict(press=.9))],
        'quoteright': [comma(0, q1)], 'quotedblright': [comma(0, q1), comma(125, q1)],
        'quotesinglbase': [comma(0, b)], 'quotedblbase': [comma(0, b), comma(125, b)],
        'hyphen': [line((0, mid - 10), (190, mid + 10))], 'endash': [line((0, mid), (380, mid))], 'emdash': [line((0, mid), (720, mid))],
        'underscore': [line((0, -110), (460, -110), w=.7)],
        'parenleft': [(par, {})], 'parenright': [(rap, {})],
        'bracketleft': [line((170, T + 10), (40, T + 10), (40, D), (170, D), w=.7, press=.6)] if not pointed else [S('170,%g -- 40,%g -- 40,%g -- 170,%g' % (T, T, D, D))],
        'bracketright': [line((0, T + 10), (130, T + 10), (130, D), (0, D), w=.7)] if not pointed else [S('0,%g -- 130,%g -- 130,%g -- 0,%g' % (T, T, D, D))],
        'braceleft': [('200,%g:200 110,%g:-90 30,%g:215' % (T + 10, (T + mid) / 2 + 40, mid - 10), {}), ('30,%g:-35 110,%g:-90 200,%g:-20' % (mid - 10, (D + mid) / 2 - 40, D), {})],
        'braceright': [('0,%g:-20 90,%g:-90 170,%g:-35' % (T + 10, (T + mid) / 2 + 40, mid - 10), {}), ('170,%g:215 90,%g:-90 0,%g:200' % (mid - 10, (D + mid) / 2 - 40, D), {})],
        'slash': [S('0,%g -- %g,%g' % (D + 40, 260 if not pointed else 170, T + 20), **({} if not pointed else {}))],
        'backslash': [line((0, T + 20), (260, D + 40), w=.7)], 'bar': [line((0, T + 40), (0, D), w=.6)],
        'brokenbar': [line((0, T + 40), (0, mid + 60), w=.6), line((0, mid - 60), (0, D), w=.6)],
        'fraction': [S('0,%g -- 300,%g' % (lo, T))],
        'at': [G('430,250:-100*.55 400,170:-90*.55 500,170:40*.5 590,360:90*.5 330,600:180*.5 40,280:-90*.6 320,-60:0*.5 520,20:35*.4'),
               G('420,400:170*.5 230,240:-90*.6 300,150:0*.5 425,400:75*.5')],
        'numbersign': [line((130, Y(620)), (90, Y(40)), w=.6), line((300, Y(620)), (260, Y(40)), w=.6), line((20, Y(230)), (360, Y(230)), w=.6), line((40, Y(430)), (380, Y(430)), w=.6)],
        'percent': [G('130,650:180*.6 40,520:-90*.6 130,390:0*.6 220,520:90*.6 130,650:180*.6'), G('460,270:180*.6 370,135:-90*.6 460,0:0*.6 550,135:90*.6 460,270:180*.6'), S(fit('110,0 -- 470,660', 1, k, lo))],
        'ampersand': [G('520,330:100*.5 440,400:200*.5 330,140:235 180,0:180 30,150:90 170,350:35 300,540:90 210,660:180 120,540:-90 260,270:-58 420,40:-35 540,60:50*.6')],
        'asterisk': [line((90, T), (90, T - 200), w=.55), line((5, T - 55), (175, T - 145), w=.55), line((5, T - 145), (175, T - 55), w=.55)],
        'plus': [line((0, 270), (320, 270), w=.8), line((160, 430), (160, 110), w=.8)], 'minus': [line((0, 270), (320, 270), w=.8)],
        'equal': [line((0, 350), (320, 350), w=.8), line((0, 190), (320, 190), w=.8)],
        'plusminus': [line((0, 330), (320, 330), w=.8), line((160, 480), (160, 180), w=.8), line((0, 60), (320, 60), w=.8)],
        'multiply': [line((30, 400), (290, 140), w=.7), line((30, 140), (290, 400), w=.7, angle=110)],
        'divide': [line((0, 270), (320, 270), w=.8), dot(160, 430, .8), dot(160, 110, .8)],
        'less': [line((300, 430), (20, 270), (300, 110), w=.7)], 'greater': [line((20, 430), (300, 270), (20, 110), w=.7)],
        'logicalnot': [line((0, 320), (320, 320), (320, 170), w=.7)],
        'asciicircum': [line((0, T - 230), (120, T), (240, T - 230), w=.6)],
        'asciitilde': [('0,230:60 90,320:0 230,240:0 320,330:60', even)],
        'guilsinglleft': [line((130, mid + 120), (20, mid), (130, mid - 120), w=.65)], 'guilsinglright': [line((20, mid + 120), (130, mid), (20, mid - 120), w=.65)],
        'guillemotleft': [line((130, mid + 120), (20, mid), (130, mid - 120), w=.65), line((270, mid + 120), (160, mid), (270, mid - 120), w=.65)],
        'guillemotright': [line((20, mid + 120), (130, mid), (20, mid - 120), w=.65), line((160, mid + 120), (270, mid), (160, mid - 120), w=.65)],
        'degree': [('90,%g:180*.55 10,%g:-90*.55 90,%g:0*.55 170,%g:90*.55 90,%g:180*.55' % (T, T - 85, T - 170, T - 85, T), {})],
        'section': [G('270,560:110 180,660:180 80,560:-90 200,400:-40 310,260:-90 200,150:215*.6'), G('190,490:205*.6 80,370:-90 200,230:-40 300,90:-90 180,-20:180 70,80:95')],
        'paragraph': [G('330,650:180 60,480:-90 230,330:0'), line((250, T), (250, D + 40), w=.7), line((370, T), (370, D + 40), w=.7), line((240, T), (420, T), w=.7)],
        'currency': [('170,420:180*.6 50,290:-90*.6 170,160:0*.6 290,290:90*.6 170,420:180*.6', even), line((10, 450), (75, 385), w=.6), line((330, 130), (265, 195), w=.6), line((10, 130), (75, 195), w=.6), line((330, 450), (265, 385), w=.6)],
        'dollar': [G('330,540:105 200,630:180 70,490:-90 200,340:-38 340,170:-90 190,30:180 50,130:100'), line((215, T + 60), (185, -60 + lo), w=.4)],
        'cent': [('250,%g:115 160,%g:180 50,%g:-90 150,%g:0 260,%g:50' % (X - lo - 60, X - lo, X / 2, lo, lo + 70), {}), line((185, X + 80), (135, -70), w=.4)],
        'sterling': [G('340,540:105 240,660:180 140,500:-90 140,200:-95 40,10:220'), G('40,10:35 150,40:-5 270,0:-8 380,90:60'), line((40, Y(320)), (290, Y(330)), w=.7)],
        'yen': [G('20,650 -- 190,320 -- 190,0'), G('370,660 -- 190,320', press=.3), line((60, Y(270)), (330, Y(270)), w=.6), line((60, Y(150)), (330, Y(150)), w=.6)],
        'Euro': [G('400,540:115 280,660:180 80,330:-90 270,0:0 400,110:55'), line((0, Y(390)), (310, Y(400)), w=.6), line((0, Y(260)), (290, Y(270)), w=.6)],
        'uni20B9': [line((30, T), (350, T), w=.75), line((30, Y(470)), (350, Y(470)), w=.75), G('60,650:0 260,520:-90 60,330:185 -- 280,0')],
        'mu': None, 'ordfeminine': None,
    })
    for n in ('mu', 'ordfeminine'):
        out.pop(n)
    up = {}
    e = dict(press=.62) if pointed else {}
    t = dict(e, angle=105)
    base = X + (62 if not pointed else 40)
    P = lambda *p, **o: (' -- '.join('%g,%g*%s' % (a, base + b_, w) for a, b_, w in p), o)
    up['acutecomb'] = [P((62, 150, .75), (-22, 38, .4), **t)]
    up['gravecomb'] = [P((-62, 150, .75), (22, 38, .4), **e)]
    up['circumflexcomb'] = [P((-88, 48, .5), (0, 140, .6), (88, 48, .5), **e)]
    up['caroncomb'] = [P((-88, 140, .5), (0, 48, .6), (88, 140, .5), **e)]
    up['tildecomb'] = [('-100,%g:60*.6 -40,%g:-8*.6 36,%g:-8*.6 100,%g:60*.6' % (base + 60, base + 116, base + 72, base + 126), e)]
    up['macroncomb'] = [P((-90, 90, .6), (90, 90, .6), **e)]
    up['brevecomb'] = [('-82,%g:-80*.5 0,%g:0*.5 82,%g:80*.5' % (base + 140, base + 48, base + 140), e)]
    up['dotaccentcomb'] = [dot(0, base + 90, .85)]
    up['dieresiscomb'] = [dot(-68, base + 90, .8), dot(68, base + 90, .8)]
    up['ringcomb'] = [('0,%g:180*.42 -54,%g:-90*.42 0,%g:0*.42 54,%g:90*.42 0,%g:180*.42' % (base + 152, base + 95, base + 38, base + 95, base + 152), {})]
    up['hungarumlautcomb'] = [P((10, 150, .7), (-70, 38, .4), **t), P((130, 150, .7), (50, 38, .4), **t)]
    up['cedillacomb'] = [('10,%g*.4 -- -6,-44*.4 64,-104:-90*.6 -56,-158:165*.4' % (10 + lo * .4), {})]
    up['ogonekcomb'] = [('30,%g:215*.5 -26,-84:-90*.5 62,-138:22*.4' % (10 + lo * .4), {})]
    up['commaaccentcomb'] = [comma(0, -82, .8)]
    up['commaturnedcomb'] = [('34,%g*.3 -- 0,%g*.8' % (base + 165, base + 60), e)] if not pointed else [('30,%g:215*0 -6,%g:-80*0' % (base + 165, base + 70), dict(ball=26))]
    up['caronaltcomb'] = [comma(0, q1 + 20, .85)]
    return out, up, lo
