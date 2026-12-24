"""Copperplate: a pointed flexible nib on a steep slant. Lowercase letters join, and know what they join to.

Every small letter is written with one of three beginnings and one of two endings:
    lo  the usual join, arriving low from the letter before     hi  arriving high, after b o r v w
    in  the first letter of a word, with a lead-in stroke
    on  the ending that runs on into the next letter            fin the last letter of a word, with a longer flick
"""
from ink import Pointed

SLANT, HAIR, STEM = 33, 14, 66
XH, CAP, ASC, DESC = 400, 760, 820, -392
JOIN, HIGH = '170:67', '335:12'
HIGH_EXIT = set('bovw')


def S(spec, **k):
    return (spec, k)


def letter(c, start='lo', end='on'):
    """-> strokes, advance, x of the accent"""
    st = []
    lo, hi, ini = start == 'lo', start == 'hi', start == 'in'
    fin = end == 'fin'

    def into(x, y=XH - 16):                                 # hairline up to the head of a stem
        st.append(S({'lo': '0,170:67 %g,%g:62', 'in': '-100,2:22 0,170 %g,%g:62', 'hi': '0,335:12 %g,%g:62'}[start] % (x, y)))

    def lead():                                        # hairline that is about to turn over into a downstroke
        return {'lo': '0,170:67', 'in': '-100,2:22 0,170', 'hi': '0,335:12'}[start]

    def touch():                                       # hairline that meets the side of an oval
        if lo:
            st.append(S('0,170:67 58,262:56'))
        elif hi:
            st.append(S('0,335:12 70,345:8'))

    def out(s):                                        # the turn at the foot of a stem at s
        if fin:
            return '%g,-6:0 %g,225:66' % (s + 62, s + 228)
        return '%g,-6:0 %g,170:67' % (s + 62, s + 140)

    def stem(s, top=XH, head='cut'):
        st.append(S('%g,%g -- %g,150 %s' % (s, top, s, out(s)), head=head))
        return s + 140

    def away(t):                                       # the high ending of b v w
        st.append(S('%g,388:-95*0 %g,333:-12*0 %s' % (t, t + 30, '%g,410:62' % (t + 132) if fin else '%g,335:12' % (t + 85)), ball0=15))
        return t + 85

    def loop(s, foot):
        st.append(S('%s %g,665 %g,822:180 %g,680:-90 -- %s' % ({'lo': '0,170:67', 'in': '-100,2:22 0,170', 'hi': '0,335:14'}[start],
                                                                 s + 80, s + 42, s, foot)))

    def oval(x, w=200):
        c = x + w / 2
        st.append(S('%g,330:112 %g,406:180 %g,196:-90 %g,-6:0 %g,204:90 %g,330:112' % (c + w * .42, c + 6, x, c - 6, x + w, c + w * .42)))
        return c

    def tail(s, top=XH):                               # descender with a loop to the left
        st.append(S('%g,%g -- %g,-190 %g,-392:180 %g,-300:88 %s' %
                    (s, top, s, s - 66, s - 126, '%g,40:52 %g,205:68' % (s + 95, s + 205) if fin else '%g,170:67' % (s + 140)), head='cut'))
        return s + 140

    top = None
    if c in 'iıjȷ':
        into(95)
        adv = stem(95) if c in 'iı' else tail(95)
        top = 95
        if c in 'ij':
            st.append(S('95,575:0 96,575:0', dot=30))
    elif c == 'u':
        into(95)
        st.append(S('95,400 -- 95,150 158,-6:0 292,340:82', head='cut'))
        adv = stem(292)
        top = 195
    elif c in 'nm':
        st.append(S(lead() + ' 82,406:0 136,290:-90 -- 136,0', tail='cut'))
        s = 136
        for _ in range(1 if c == 'n' else 2):
            last = s
            s += 204
            st.append(S('%g,20:86 %g,406:0 %g,285:-90 -- %g,%s' % (last, s - 62, s, s, '150 ' + out(s) if _ == (0 if c == 'n' else 1) else '0'),
                        tail='' if _ == (0 if c == 'n' else 1) else 'cut'))
        adv = s + 140
        top = 215 if c == 'n' else 300
    elif c in 'adgq':
        touch()
        x = 52 if not ini else 0
        oval(x)
        s = x + 208
        if c == 'a':
            adv = stem(s)
        elif c == 'd':
            adv = stem(s, 790)
        elif c == 'g':
            adv = tail(s)
        else:
            st.append(S('%g,400 -- %g,-215 %g,-392:0 %g,-290:92 %g,-20:118' % (s, s, s + 52, s + 96, s + 2), head='cut'))
            st.append(S('%g,-20:20 %g,170:67' % (s, s + 140)))
            adv = s + 140
        top = x + 120
    elif c == 'o':
        touch()
        x = 52 if not ini else 0
        k = oval(x)
        st.append(S('%g,403:-40*0 %g,330:-20*0 %s' % (k + 14, k + 84, '%g,415:62' % (k + 225) if fin else '%g,335:12' % (k + 165))))
        adv, top = k + 165, k
    elif c in 'ce':
        touch()
        x = 52 if not ini else 0
        if c == 'c':
            st.append(S('%g,318:80 %g,406:180 %g,190:-90 %s' % (x + 158, x + 98, x, out(x + 38)), ball0=19))
        else:
            st.append(S('%g,176:18 %g,300:90 %g,406:180 %g,190:-90 %s' % (x + 2, x + 160, x + 98, x, out(x + 38))))
        adv, top = x + 178, x + 98
    elif c == 'b':
        loop(100, '100,150 166,-6:0 262,200:90 236,388:112')
        adv = away(236)
        top = 150
    elif c == 'h':
        loop(100, '100,0')
        st[-1][1]['tail'] = 'cut'
        st.append(S('100,20:86 234,406:0 296,285:-90 -- 296,150 ' + out(296)))
        adv, top = 436, 200
    elif c == 'l':
        loop(100, '100,150 ' + out(100))
        adv, top = 240, 100
    elif c in 'kĸ':
        if c == 'k':
            loop(100, '100,0')
            st[-1][1]['tail'] = 'cut'
        else:
            into(95)
            st.append(S('95,400 -- 95,0', head='cut', tail='cut'))
        st.append(S('100,60:80 226,406:0 284,335:-92 158,212:184'))
        st.append(S('158,212:0 236,110:-82 ' + out(238)))
        adv, top = 378, 180
    elif c == 'f':
        loop(100, '100,-215 152,-392:0 196,-290:92 102,20:118')
        st.append(S('102,20:10 ' + ('250,105:46 326,240:70' if fin else '215,170:67')))
        adv, top = 215, 100
    elif c == 'ſ':
        loop(100, '100,-375')
        st[-1][1]['tail'] = 'cut'
        adv, top = 190, 100
    elif c == 'p':
        into(95)
        st.append(S('95,520 -- 95,-375', head='cut', tail='cut'))
        st.append(S('95,20:86 229,406:0 291,285:-90 -- 291,150 ' + out(291)))
        adv, top = 431, 200
    elif c == 'r':
        st.append(S(lead() + ' 88,446:78', ball=16))
        st.append(S('88,446:-84 132,384:0 176,385:4 206,320:-90 -- 206,150 ' + out(206)))
        adv, top = 346, 150
    elif c == 's':
        st.append(S(lead() + ' 100,428:72'))
        st.append(S('100,428:-84 146,270:-66 186,120:-92 100,-6:180 34,56:88', ball=17))
        st.append(S('96,-6:0 ' + ('205,75:44 280,225:70' if fin else '232,170:67')))
        adv, top = 232, 110
    elif c == 't':
        into(95)
        adv = stem(95, 640)
        st.append(S('-12,418:28 92,424:0 222,446:24'))
        top = 95
    elif c in 'vw':
        if c == 'v':
            st.append(S(lead() + ' 80,406:0 132,290:-90 -- 132,150 192,-6:0 282,220:88 258,388:112'))
            adv = away(258)
            top = 190
        else:
            st.append(S(lead() + ' 80,406:0 132,290:-90 -- 132,150 186,-6:0 306,345:82'))
            st.append(S('310,400 -- 310,150 376,-6:0 466,220:88 442,388:112', head='cut'))
            adv = away(442)
            top = 300
    elif c == 'x':
        st.append(S(lead() + ' 66,406:0 138,200:-74 ' + out(152)))
        st.append(S('272,368:112*0 232,404:190*0 146,200:240*0 62,-4:185*0 18,38:95*0', ball0=14, ball=14))
        adv, top = 292, 160
    elif c == 'y':
        st.append(S(lead() + ' 80,406:0 132,290:-90 -- 132,150 186,-6:0 316,345:82'))
        adv = tail(320)
        top = 200
    elif c == 'z':
        st.append(S(lead() + ' 82,406:0 160,318:-92 78,196:206'))
        st.append(S('78,196:14 172,60:-90 172,-215:-90 96,-392:180 40,-305:88 %s' % ('270,60:54 370,225:68' if fin else '292,170:67')))
        adv, top = 292, 120
    else:
        raise KeyError(c)
    return st, adv, top


def foot(x, top=740):
    """The great curved stem of the capitals, ending in an oval swirl to the left."""
    return S('%g,%g:-94 %g,380:-92 %g,-6:182 %g,84:90 %g,166:0*0 %g,118:-92*0' % (x, top, x - 16, x - 125, x - 225, x - 160, x - 118), w=1.18, ball=13)


UP = '20,120:-92*0 90,-6:0*0 '                          # the hairline that climbs into A, M and N
CURL = '%g,585:-90*0 %g,492:0*0 '                       # a small hook that swings into a capital
TURN = '%g,150 %g,-6:0 %g,170:67'


def turn(s):
    return TURN % (s, s + 62, s + 140)


HEAVY = dict(w=1.18)
CAPS = {
    'A': [S(UP + '250,250*0 442,752:66*0'), S('440,756 -- ' + turn(440), **HEAVY), S('190,318:-70*0 262,262:0*0 420,318*0 560,318:-18*0')],
    'B': [foot(300, 700), S(CURL % (75, 150) + '262,640*0 410,766:0 540,612:-90 405,418:186*0 372,440:80*0 420,432:-8*0 592,205:-90 400,-6:180 262,64:125*0', ball0=13, **HEAVY)],
    'C': [S('330,590:-92*0 392,505:0*0 492,640:90*0 372,766:180 110,340:-91 300,-6:0 478,170:66', ball0=13, **HEAVY)],
    'D': [S('300,690:-93 272,300:-92 168,40:215 96,52:95*0 170,86:-4*0 330,-6:0 602,390:90 395,766:180 118,610:-93*0 188,505:0*0 262,575:88*0', ball=13, **HEAVY)],
    'E': [S('322,598:-92*0 372,528:0*0 452,652:90*0 345,766:180 200,592:-90 318,420:0*0 345,450:92*0 300,452:192*0 112,212:-91 300,-6:0 478,170:66', ball0=13, **HEAVY)],
    'F': [foot(330, 690), S(CURL % (75, 150) + '300,700:28*0 420,728:-6 640,800:36*0', ball0=13), S('205,372:40*0 300,392:-8*0 450,412:40*0')],
    'G': [S('330,590:-92*0 392,505:0*0 492,640:90*0 372,766:180 110,340:-91 290,-6:0 452,215*0 470,345:86*0', ball0=13, **HEAVY),
          S('472,350 -- 472,-190 402,-392:180 338,-300:88 612,170:67', head='cut')],
    'H': [S(CURL % (55, 122) + '268,745:64*0', ball0=13), foot(268, 745), S('640,672:95*0 580,766:180*0 506,600:-91 -- ' + turn(500), ball0=13, **HEAVY),
          S('110,330:55*0 200,400:0*0 330,372:-6*0 506,430:30*0')],
    'I': [S('330,452:215*0 118,560:90*0 345,766:0*0 392,655:-93 368,300:-94 250,-6:182 145,84:90 212,166:0*0 254,118:-92*0', ball=13, **HEAVY)],
    'J': [S('330,452:215*0 118,560:90*0 345,766:0*0 385,640:-91 -- 380,-180 310,-392:180 246,-300:88 520,170:67', **HEAVY)],
    'K': [S(CURL % (55, 122) + '268,745:64*0', ball0=13), foot(268, 745), S('650,672:95*0 592,766:180*0 440,560*0 256,392:205*0', ball0=13),
          S('300,410:12*0 400,300:-80 ' + '%g,-6:0 %g,170:67' % (478, 560), **HEAVY)],
    'L': [S('232,585:-92*0 300,505:0*0 420,660:90*0 340,766:180 236,590:-91 214,260:-94 100,-6:184*.4 40,44:90*0 120,92:-4*0 320,-4:-6*.7 520,170:67', ball0=13, **HEAVY)],
    'M': [S(UP + '220,250*0 372,752:68*0'), S('370,756 -- 370,0', tail='cut', w=1.0), S('370,14:80*0 625,752:74*0'), S('624,756 -- ' + turn(624), **HEAVY)],
    'N': [S(UP + '200,250*0 330,752:70*0'), S('330,756:-88 352,380:-86 410,2:-78', **HEAVY), S('410,2:80*0 500,560*0 610,766:0*0 672,690:-92*0', ball=13)],
    'O': [S('252,470:200*0 176,570:92*0 330,768:0*0 560,400:-90*0 320,-6:180 92,370:90*0'), S('330,768:180*0 92,370:-90 320,-6:0*0', **HEAVY)],
    'P': [foot(300, 700), S(CURL % (75, 150) + '262,640*0 415,766:0 562,590:-90 415,376:182*0 330,420:120*0', ball0=13, **HEAVY)],
    'Q': [S('252,470:200*0 176,570:92*0 330,768:0*0 560,400:-90*0 320,-6:180 92,370:90*0'), S('330,768:180*0 92,370:-90 320,-6:0*0', **HEAVY),
          S('190,30:80*0 262,110:0 430,-10:-40 610,-20:35*0')],
    'R': [foot(300, 700), S(CURL % (75, 150) + '262,640*0 415,766:0 552,600:-90 415,398:182*0 345,420:100*0 385,440:0*0 482,300:-84 ' + '%g,-6:0 %g,170:67' % (560, 642), ball0=13, **HEAVY)],
    'S': [S('352,585:-92*0 412,505:0*0 520,650:90*0 405,766:180 262,600:-90 350,380:-58 410,200:-91 235,-6:180 70,92:90*0 142,186:0*0 190,128:-92*0', ball0=13, ball=13, **HEAVY)],
    'T': [foot(360, 690), S(CURL % (75, 150) + '310,700:28*0 440,728:-6 670,800:36*0', ball0=13)],
    'U': [S('50,640:85*0 138,766:0*0 226,610:-91 -- 226,190 332,-6:0*0 492,300:84*0', ball0=13, **HEAVY), S('500,756 -- ' + turn(500), head='cut')],
    'V': [S('50,640:85*0 138,766:0*0 232,610:-88 256,260:-84 316,0:-72', ball0=13, **HEAVY), S('316,0:78*0 440,520*0 580,766:0*0 640,690:-92*0', ball=13)],
    'W': [S('50,640:85*0 138,766:0*0 232,610:-88 256,260:-84 316,0:-72', ball0=13, **HEAVY), S('316,0:78*0 500,752:72*0'), S('500,756:-88 520,300:-85 580,0:-74', **HEAVY),
          S('580,0:78*0 704,520*0 844,766:0*0 904,690:-92*0', ball=13)],
    'X': [S('70,640:85*0 158,766:0*0 270,590:-84 372,170:-78 ' + '%g,-6:0 %g,170:67' % (462, 545), ball0=13, **HEAVY),
          S('622,672:95*0 560,766:180*0 326,390*0 90,-6:182*0 28,76:90*0', ball0=13, ball=13)],
    'Y': [S('50,640:85*0 138,766:0*0 226,610:-91 -- 226,430 322,250:0*0 488,520:82*0', ball0=13, **HEAVY), S('496,756 -- 496,-190 426,-392:180 362,-300:88 636,170:67', head='cut')],
    'Z': [S(CURL % (75, 150) + '330,766:0*0 480,690:-92*0.5 300,360:232*0.7 100,20:225*0', ball0=13, **HEAVY), S('100,20:30*0 200,92:0*0.3 350,0:-12 560,170:62*0', w=.8), S('190,372:30*0 280,398:-4*0 400,410:30*0')],
}
CAP_KERN = {'A': 118, 'H': 118, 'K': 118, 'M': 118, 'R': 118, 'X': 118, 'U': 118, 'L': 100, 'C': 90, 'E': 90, 'G': 120, 'J': 120, 'Y': 120, 'Z': 100}


PEN = Pointed(SLANT, HAIR, STEM)
