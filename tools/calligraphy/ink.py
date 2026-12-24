"""Pens, paths and outlines.

A letter is written, not constructed: each stroke is the path a hand takes, and a pen model turns the path into ink.

Path grammar (one string per stroke), knots separated by spaces:
    x,y            a point; the curve through the points is chosen by Hobby's algorithm (as in METAFONT)
    x,y:d          ... travelling in direction d (degrees, 0 right, 90 up)
    x,y:a/b        a corner: arrives in direction a, leaves in direction b
    x,y*m          pressure (pointed pen) or nib length (broad nib) multiplier here, 1 by default
    x,y@n          broad nib only: the pen is turned to n degrees here
    --             a straight line between its neighbours

Pointed: a flexible nib. It spreads on downstrokes and closes to a hairline everywhere else.
Broad:   an edged nib held at a fixed angle. Thick and thin come from the direction of travel alone.
"""
import math
import re
import numpy as np
import pyclipper

SCALE = 256.0
_KNOT = re.compile(r'^(-?[\d.]+),(-?[\d.]+)(?::(-?[\d.]+)(?:/(-?[\d.]+))?)?(?:\*([\d.]+))?(?:@(-?[\d.]+))?$')


def parse(spec):
    knots, line = [], False
    for tok in spec.split():
        if tok == '--':
            line = True
            continue
        m = _KNOT.match(tok)
        if not m:
            raise ValueError('bad knot %r in %r' % (tok, spec))
        x, y, a, b, w, n = m.groups()
        a = None if a is None else math.radians(float(a))
        b = a if b is None else math.radians(float(b))
        knots.append(dict(p=complex(float(x), float(y)), i=a, o=b, m=1.0 if w is None else float(w),
                          n=None if n is None else float(n), line=line))
        line = False
    return knots


def _wrap(a):
    return (a + math.pi) % (2 * math.pi) - math.pi


def _rho(t, f):
    s2 = math.sqrt(2)
    return (2 + s2 * (math.sin(t) - math.sin(f) / 16) * (math.sin(f) - math.sin(t) / 16) * (math.cos(t) - math.cos(f))) / \
        (1 + 0.5 * (math.sqrt(5) - 1) * math.cos(t) + 0.5 * (3 - math.sqrt(5)) * math.cos(f))


def hobby(knots):
    """Cubic control points, one [p0, c1, c2, p3] per segment."""
    n = len(knots)
    # a straight neighbour gives a curve its direction
    for k in range(1, n):
        if knots[k]['line']:
            d = np.angle(knots[k]['p'] - knots[k - 1]['p'])
            a, b = knots[k - 1], knots[k]
            a['lo'], b['li'] = d, d
    for k, q in enumerate(knots):
        if q['i'] is None and 'li' in q:
            q['i'] = q['li']
            if q['o'] is None and not (k + 1 < n and knots[k + 1]['line']):
                q['o'] = q['li']
        if q['o'] is None and 'lo' in q:
            q['o'] = q['lo']
            if q['i'] is None:
                q['i'] = q['lo']
    segs, k = [], 0
    while k < n - 1:
        if knots[k + 1]['line']:
            a, b = knots[k]['p'], knots[k + 1]['p']
            segs.append([a, a + (b - a) / 3, a + 2 * (b - a) / 3, b])
            k += 1
            continue
        j = k + 1                                     # a run of curves whose inner directions are free
        while j < n - 1 and knots[j]['i'] is None and not knots[j + 1]['line']:
            j += 1
        run = knots[k:j + 1]
        z = [q['p'] for q in run]
        N = len(z) - 1
        d = [abs(z[i + 1] - z[i]) or 1e-6 for i in range(N)]
        psi = [0.0] * (N + 1)
        for i in range(1, N):
            psi[i] = _wrap(np.angle(z[i + 1] - z[i]) - np.angle(z[i] - z[i - 1]))
        A, B = np.zeros((N + 1, N + 1)), np.zeros(N + 1)
        if run[0]['o'] is not None:
            A[0, 0], B[0] = 1, _wrap(run[0]['o'] - np.angle(z[1] - z[0]))
        else:
            A[0, 0], A[0, 1] = 1, 1
            B[0] = -psi[1] if N > 1 else 0
        for i in range(1, N):
            A[i, i - 1] = 1 / d[i - 1]
            A[i, i] = 2 / d[i - 1] + 2 / d[i]
            A[i, i + 1] = 1 / d[i]
            B[i] = -2 * psi[i] / d[i - 1] - (psi[i + 1] / d[i] if i + 1 < N else 0)
        end = run[-1]['i']
        if end is not None:
            A[N, N], B[N] = 1, _wrap(end - np.angle(z[N] - z[N - 1]))   # theta_N measured from the last chord
        else:
            A[N, N - 1], A[N, N] = 1, 1 if N > 1 else 1
            if N == 1 and run[0]['o'] is None:
                A[N] = [0, 1]
        th = np.linalg.lstsq(A, B, rcond=None)[0]
        for i in range(N):
            chord = z[i + 1] - z[i]
            t = th[i]
            f = -th[N] if i == N - 1 else -psi[i + 1] - th[i + 1]
            t, f = _wrap(t), _wrap(f)
            r, s = _rho(t, f), _rho(f, t)
            r, s = min(max(r, 0.2), 3.2), min(max(s, 0.2), 3.2)
            segs.append([z[i], z[i] + np.exp(1j * t) * chord * r / 3, z[i + 1] - np.exp(-1j * f) * chord * s / 3, z[i + 1]])
        k = j
    return segs


def smooth(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def trace(spec, step=3.0):
    """Walk the path: points, unit directions, multiplier, nib angle (nan where not set), distance walked."""
    kn = parse(spec)
    segs = hobby(kn)
    P, D, M, A = [], [], [], []
    for s, (a, b) in zip(segs, zip(kn[:-1], kn[1:])):
        p0, c1, c2, p3 = s
        L = abs(c1 - p0) + abs(c2 - c1) + abs(p3 - c2)
        n = max(3 if b['line'] else 10, int(L / step))
        t = np.linspace(0, 1, n + 1)
        u = 1 - t
        z = u ** 3 * p0 + 3 * u * u * t * c1 + 3 * u * t * t * c2 + t ** 3 * p3
        dz = 3 * (u * u * (c1 - p0) + 2 * u * t * (c2 - c1) + t * t * (p3 - c2))
        bad = abs(dz) < 1e-6
        dz[bad] = (p3 - p0)
        P.append(z)
        D.append(dz / abs(dz))
        q = smooth(t)
        M.append(a['m'] + (b['m'] - a['m']) * q)
        na, nb = a['n'], b['n']
        A.append(_angles(na, nb, q))
    P, D, M, A = map(np.concatenate, (P, D, M, A))
    s = np.r_[0, np.cumsum(abs(np.diff(P)))]
    return P, D, M, A, s


def _angles(na, nb, q):
    """nib angle as an offset from the resting angle is resolved by the pen; here: value and how much of it applies"""
    out = np.zeros(len(q), complex)
    va, vb = (0 if na is None else na), (0 if nb is None else nb)
    wa, wb = (0 if na is None else 1), (0 if nb is None else 1)
    out.real = va * wa * (1 - q) + vb * wb * q
    out.imag = wa * (1 - q) + wb * q
    return out


# ------------------------------------------------------------------ polygons
def clip(p):
    p = np.asarray(p)
    if np.iscomplexobj(p):
        p = np.column_stack([p.real, p.imag])
    return np.rint(p * SCALE).astype(np.int64).tolist()


def union(paths):
    pc = pyclipper.Pyclipper()
    ok = False
    for p in paths:
        if len(p) > 2:
            try:
                pc.AddPath(p, pyclipper.PT_SUBJECT, True)
                ok = True
            except pyclipper.ClipperException:
                pass
    if not ok:
        return []
    return pc.Execute(pyclipper.CT_UNION, pyclipper.PFT_NONZERO, pyclipper.PFT_NONZERO)


def cross(paths, box):
    if not paths:
        return []
    pc = pyclipper.Pyclipper()
    pc.AddPaths(paths, pyclipper.PT_SUBJECT, True)
    pc.AddPath(box, pyclipper.PT_CLIP, True)
    return pc.Execute(pyclipper.CT_INTERSECTION, pyclipper.PFT_NONZERO, pyclipper.PFT_NONZERO)


def grow(paths, r):
    o = pyclipper.PyclipperOffset(2.0, 0.06 * SCALE)
    o.AddPaths(paths, pyclipper.JT_ROUND, pyclipper.ET_CLOSEDPOLYGON)
    return o.Execute(r * SCALE)


def disc(c, r, n=48):
    a = np.linspace(0, 2 * math.pi, n, endpoint=False)
    return c + r * np.exp(1j * a)


def positive(poly):
    return poly if pyclipper.Orientation(poly) else poly[::-1]


class Pointed:
    """A flexible pointed nib. The hand writes in an upright frame and the page is sheared by the slant."""

    def __init__(self, slant, hair, stem):
        self.k = math.tan(math.radians(slant))
        self.hair, self.stem = hair, stem

    def lean(self, z):
        return z + self.k * z.imag

    def hand(self, f, s, hard0, hard1, reach=88.0):
        """A hand eases on and off the nib: it lets go before the turn comes and never jumps. hard0/hard1: the stroke
        starts/stops at full pressure (a squared-off end)."""
        n = max(8, int(s[-1] / 4))
        t = np.linspace(0, s[-1], n)
        g = np.interp(t, s, f)
        r = max(1, int(round(reach / (t[1] - t[0]))))
        pad = np.r_[np.full(r * 2, g[0] if hard0 else min(g[0], 0.0)), g, np.full(r * 2, g[-1] if hard1 else min(g[-1], 0.0))]
        low = np.min(np.lib.stride_tricks.sliding_window_view(pad, 2 * (r // 4) + 1), axis=1)       # eased by the lowest nearby
        q = np.pad(low, r // 4, mode='edge')
        win = np.hanning(r * 2 + 3)
        q = np.convolve(np.pad(q, r + 1, mode='edge'), win / win.sum(), mode='valid')
        q = np.interp(s, t, q[r * 2:r * 2 + n])
        if not hard0:
            q = q * smooth(s / 170.0)
        if not hard1:
            q = q * smooth((s[-1] - s) / 170.0)
        return q

    def ink(self, spec, head='', tail='', w=1.0, ball=0.0, ball0=0.0, press=0.0, **_):
        """head/tail: 'cut' = squared off along the line; ball/ball0: radius of a drop at the end/start;
        press: least pressure everywhere (0..1)."""
        P, D, M, _, s = trace(spec)
        down = np.clip(-D.imag, 0, 1)
        f = self.hand(np.maximum(smooth((down - 0.25) / 0.75), press) * M, s, head == 'cut', tail == 'cut')
        W = self.hair + (self.stem * w - self.hair) * f
        L = s[-1]
        for r, dist in ((ball, L - s), (ball0, s)):
            if r:
                g = smooth(1 - np.clip((dist - r * 0.5) / (r * 3.4), 0, 1))
                W = W + (2 * r - W) * g
        Q = self.lean(P)
        d = D + self.k * D.imag
        d = d / abs(d)
        nrm = 1j * d
        off = nrm * W / 2
        for end, i in ((head, 0), (tail, -1)):
            if end == 'cut':
                hw = W[i] / 2 / max(abs(d[i].imag), 0.4)
                sgn = -1 if d[i].imag > 0 else 1
                off[i] = sgn * hw
        a, b = Q + off, Q - off
        out = union([clip(np.concatenate([a, b[::-1]]))])
        for end, i in ((head, 0), (tail, -1)):
            if end == 'cut':                          # nothing may stand proud of a squared-off end
                y, up = Q[i].imag, (d[i].imag < 0) == (i == 0)
                far = y + (4000 if not up else -4000)
                box = clip(np.array([-9000 + 1j * y, 9000 + 1j * y, 9000 + 1j * far, -9000 + 1j * far]))
                out = cross(out, box)
        for end, i in ((head, 0), (tail, -1)):
            if end != 'cut':
                out.append(positive(clip(disc(Q[i], W[i] / 2, 40))))
        return union(out)


class Broad:
    """An edged nib of a given length held at an angle; edge is the thickness of the metal."""

    def __init__(self, slant, length, angle, edge):
        self.k = math.tan(math.radians(slant))
        self.length, self.angle, self.edge = length, angle, edge
        self.stem, self.hair = length, edge

    def lean(self, z):
        return z + self.k * z.imag

    def ink(self, spec, w=1.0, angle=None, **_):
        P, D, M, A, s = trace(spec)
        rest = self.angle if angle is None else angle
        ang = np.radians(A.real + (1 - A.imag) * rest)
        Q = self.lean(P)
        v = np.exp(1j * ang) * (self.length * w * M - self.edge).clip(0) / 2
        a, b = Q + v, Q - v
        quads = []
        for i in range(len(Q) - 1):                   # the nib's footprint between neighbouring moments
            q = clip(np.array([a[i], a[i + 1], b[i + 1], b[i]]))
            ar = pyclipper.Area(q)
            if abs(ar) > 1:
                quads.append(positive(q))
        body = union(quads)
        thin = [positive(clip(np.array([a[i], b[i], b[i] + 0.3j, a[i] + 0.3j]))) for i in (0, len(Q) - 1)]
        # hairline moments: the path along the nib's own direction has no area until the edge is added
        line = pyclipper.PyclipperOffset(2.0, 0.06 * SCALE)
        for e in (a, b):
            line.AddPath(clip(e), pyclipper.JT_ROUND, pyclipper.ET_OPENROUND)
        rail = line.Execute(self.edge / 2 * SCALE)
        return union(list(grow(union(body + thin), self.edge / 2)) + list(rail))


# ------------------------------------------------------------------ polygons back to curves
def _tan(p):
    v = p[min(2, len(p) - 1)] - p[0]
    return v / (abs(v) or 1)


def _bez(c, t):
    u = 1 - t
    return u ** 3 * c[0] + 3 * u * u * t * c[1] + 3 * u * t * t * c[2] + t ** 3 * c[3]


def _dot(a, b):
    return a.real * b.real + a.imag * b.imag


def _fit(p, t0, t1, err, depth=0):
    chord = abs(p[-1] - p[0])
    if len(p) < 3:
        return [(p[0], p[0] + t0 * chord / 3, p[-1] + t1 * chord / 3, p[-1])]
    s = np.r_[0, np.cumsum(abs(np.diff(p)))]
    t = s / s[-1]
    best = None
    for _ in range(5):
        u = 1 - t
        a1, a2 = t0 * 3 * u * u * t, t1 * 3 * u * t * t
        r = p - (p[0] * (u ** 3 + 3 * u * u * t) + p[-1] * (t ** 3 + 3 * u * t * t))
        c00, c01, c11 = _dot(a1, a1).sum(), _dot(a1, a2).sum(), _dot(a2, a2).sum()
        x0, x1 = _dot(a1, r).sum(), _dot(a2, r).sum()
        det = c00 * c11 - c01 * c01
        al, be = ((x0 * c11 - x1 * c01) / det, (c00 * x1 - c01 * x0) / det) if abs(det) > 1e-9 else (0, 0)
        if al < chord * 0.02 or be < chord * 0.02 or al > s[-1] * 1.5 or be > s[-1] * 1.5:
            al = be = s[-1] / 3
        c = (p[0], p[0] + t0 * al, p[-1] + t1 * be, p[-1])
        e = abs(_bez(c, t) - p)
        k = int(np.argmax(e))
        if best is None or e[k] < best[0]:
            best = (e[k], k, c)
        if e[k] < err:
            return [c]
        d1 = 3 * (u * u * (c[1] - c[0]) + 2 * u * t * (c[2] - c[1]) + t * t * (c[3] - c[2]))
        d2 = 6 * (u * (c[2] - 2 * c[1] + c[0]) + t * (c[3] - 2 * c[2] + c[1]))
        df = _bez(c, t) - p
        den = _dot(d1, d1) + _dot(df, d2)
        t = np.clip(t - np.where(abs(den) > 1e-9, _dot(df, d1) / np.where(den == 0, 1, den), 0), 0, 1)
        t = np.maximum.accumulate(t)
        t[0], t[-1] = 0, 1
    if depth > 9:
        return [best[2]]
    k = min(max(best[1], 1), len(p) - 2)
    h = min(3, k, len(p) - 1 - k)                         # a tangent read over a few samples, not one
    v = p[k + h] - p[k - h]
    v = v / (abs(v) or 1)
    return _fit(p[:k + 1], t0, -v, err, depth + 1) + _fit(p[k:], v, t1, err, depth + 1)


def curves(path, err=0.35, corner=27.0):
    """A clipped polygon as cubic segments and straight lines: ('L', a, b) or ('C', a, c1, c2, b)."""
    z = np.array([complex(x, y) for x, y in path]) / SCALE
    keep = abs(z - np.roll(z, 1)) > 0.35
    z = z[keep]
    if len(z) < 3:
        return []
    a, b = z - np.roll(z, 1), np.roll(z, -1) - z
    turn = np.degrees(np.angle(b / a))
    long_ = abs(b) > 14                               # a long edge between samples is a true straight
    cut = (abs(turn) > corner) | long_ | np.roll(long_, 1)
    idx = np.flatnonzero(cut)
    if not len(idx):
        idx = np.array([int(np.argmin(z.imag)), int(np.argmax(z.imag))])
        idx.sort()
        free = True
    else:
        free = False
    out = []
    n = len(z)
    for q, i in enumerate(idx):
        j = idx[(q + 1) % len(idx)]
        if j <= i:
            j += n
        p = z[np.arange(i, j + 1) % n]
        if len(p) == 2:
            out.append(('L', p[0], p[1]))
            continue

        def tan_at(k, fwd):
            if free or (abs(turn[k]) < 9):            # smooth joint: share one tangent, or the straight's own
                e, f = a[k], b[k]
                if abs(b[k]) > 14:
                    v = b[k]
                elif abs(a[k]) > 14:
                    v = a[k]
                else:
                    v = e / abs(e) + f / abs(f)
                v = v / abs(v)
                return v if fwd else -v
            return _tan(p) if fwd else _tan(p[::-1])
        for c in _fit(p, tan_at(i, True), tan_at(j % n, False), err):
            out.append(('C',) + tuple(c))
    return out
