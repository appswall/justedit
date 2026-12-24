"""Quick look while drawing: python proof.py copperplate OUT.png  (no font needed)"""
import sys, importlib
from PIL import Image, ImageDraw
from ink import SCALE, union, clip, disc

def paint(rows, out, k=0.32, W=1700, lh=470, base=300):
    A=3
    im=Image.new('L',(W*A,lh*len(rows)*A),255)
    for r,row in enumerate(rows):
        x=260
        for paths,adv in row:
            d=ImageDraw.Draw(im)
            for p in sorted(paths,key=lambda p:-abs(__import__('pyclipper').Area(p))):
                pts=[((x+a/SCALE)*k*A,(r*lh+base-b/SCALE*k)*A) for a,b in p]
                d.polygon(pts,fill=0 if __import__('pyclipper').Orientation(p) else 255)
            x+=adv
    im.resize((W,lh*len(rows)),Image.LANCZOS).save(out)
def ink(pen,strokes):
    ps=[]
    for spec,o in strokes:
        o=dict(o); dot=o.pop('dot',0)
        if dot:
            x,y=map(float,spec.split()[0].split(':')[0].split(','))
            ps.append(clip(disc(pen.lean(complex(x,y)),dot))); continue
        ps+=pen.ink(spec,**o)
    return union(ps)
def word(m,w):
    r=[]
    for i,c in enumerate(w):
        if c==' ': r.append(([],220)); continue
        if c in m.CAPS:
            q=ink(m.PEN,m.CAPS[c]); r.append((q, 700)); continue
        a=w[i-1] if i else ' '; b=w[i+1] if i+1<len(w) else ' '
        s,adv,_=m.letter(c,'in' if a==' ' else 'hi' if a in m.HIGH_EXIT else 'lo','fin' if b==' ' else 'on')
        r.append((ink(m.PEN,s),adv))
    return r
if __name__=='__main__':
    m=importlib.import_module(sys.argv[1])
    paint([word(m,w) for w in sys.argv[3:]],sys.argv[2])
