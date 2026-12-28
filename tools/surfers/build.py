"""Builds the surfers for Groundswell: python3 build.py OUT_DIR [name ...]

Needs SURF_ASSETS=/path/to/ara3d-data/assets (npm package ara3d-data, CC0 1.0 MakeHuman data).
Every surfer is an invented person. Wetsuits and rash vests are painted and padded here;
boardshorts are cut from a trouser pattern. See README.md.
"""
import gzip, io, json, os, struct, sys
import numpy as np
from PIL import Image
from people import PEOPLE

A = os.environ['SURF_ASSETS'].rstrip('/') + '/'
SIZE = 2048
DT = dict(Float32Array='<f4', Uint32Array='<u4', Uint8Array='u1', Uint16Array='<u2')


def pack(name):
    b = gzip.open(A + name).read()
    n = struct.unpack('<I', b[4:8])[0]
    h = json.loads(b[8:8 + n])
    base = 8 + n
    base += -base % 4
    if len(b) - base < max(a['offset'] + a['length'] * np.dtype(DT[a['type']]).itemsize for a in h['arrays']):
        base = 8 + n
    return h['meta'], {a['name']: np.frombuffer(b, DT[a['type']], a['length'], base + a['offset']) for a in h['arrays']}


BM, BA = pack('base.pack')
V0 = BA['positions'].reshape(-1, 3).astype(float)
QUADS, QUV, UV = BA['faceVerts'].reshape(-1, 4).astype(int), BA['faceUVs'].reshape(-1, 4).astype(int), BA['uvs'].reshape(-1, 2).astype(float)
TM, TA = pack('targets.pack')
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


def morph(V, name, w):
    names = [name.replace('*', s) for s in 'lr'] if '*' in name else [name]
    for n in names:
        o, c, s = TM['targets'][n]
        i = np.cumsum(TA['idx'][o:o + c].astype(int))
        # Indices and offsets are stored as running differences, split into low and high bytes
        d = [(np.cumsum(TA[k + 'lo'][o:o + c].astype(int) | TA[k + 'hi'][o:o + c].astype(int) << 8) & 65535).astype(np.uint16).view(np.int16) * s for k in 'xyz']
        V[i] += np.stack(d, 1) * w


# ---- Skeleton: the 163 source bones fold into the 58 the game animates -------------------
KEEP = {'root': 'hips', 'spine04': 'spine1', 'spine02': 'spine2', 'spine01': 'chest', 'neck01': 'neck', 'head': 'head'}
for s in 'LR':
    KEEP.update({f'clavicle.{s}': f'collar{s}', f'upperarm01.{s}': f'arm{s}', f'lowerarm01.{s}': f'fore{s}', f'lowerarm02.{s}': f'twist{s}', f'wrist.{s}': f'hand{s}',
                 f'upperleg01.{s}': f'thigh{s}', f'lowerleg01.{s}': f'shin{s}', f'foot.{s}': f'foot{s}', f'toe1-1.{s}': f'toes{s}'})
    for f in range(1, 6):
        for k in range(1, 4): KEEP[f'finger{f}-{k}.{s}'] = f'f{f}{k}{s}'
SRC = {b['name']: b for b in BM['bones']}
def home(b):  # nearest kept ancestor
    if b.startswith('toe') and b not in KEEP: return KEEP['toe1-1.' + b[-1]]
    while b not in KEEP: b = SRC[b]['parent']
    return KEEP[b]
BONES = list(KEEP.values()); BACK = {v: k for k, v in KEEP.items()}
PARENT = [-1 if n == 'hips' else BONES.index(home(SRC[BACK[n]]['parent'])) for n in BONES]
W0 = np.zeros((len(V0), len(BONES)))
_src = [BONES.index(home(b['name'])) for b in BM['bones']]
_v = np.repeat(np.arange(len(V0)), np.diff(BA['wOff'].astype(int)))
np.add.at(W0, (_v, np.array(_src)[BA['wBone'].astype(int)]), BA['wVal'])
W0 /= np.maximum(W0.sum(1, keepdims=True), 1e-9)
def joints(V): return np.array([V[BM['joints'][SRC[BACK[n]]['head']]].mean(0) for n in BONES])
J0 = joints(V0); B = BONES.index

# ---- Where we are on the body, measured on the neutral figure so patterns fit everyone ----
ARMS = [i for i, n in enumerate(BONES) if n[:-1] in ('arm', 'fore', 'twist', 'hand') or n[0] == 'f' and n[1].isdigit()]
def arm_at(P, share):
    """-1 off the arm, 0 at the shoulder, 1 at the elbow, 2 at the wrist. share: weight on arm bones."""
    p = P.copy(); p[:, 0] = abs(p[:, 0]); s, e, h = J0[B('armL')], J0[B('foreL')], J0[B('handL')]
    a, b = (p - s) @ (e - s) / ((e - s) @ (e - s)), (p - e) @ (h - e) / ((h - e) @ (h - e))
    return np.where(share > .25, np.where(a < 1, a, 1 + np.maximum(b, 0)), -1)


def normals(P, T):
    n = np.zeros_like(P); f = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    for i in range(3): np.add.at(n, T[:, i], f)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
def fan(Q): return np.concatenate([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]])
BT = fan(QUADS); BTU = fan(QUV)
def relax(P, T, w, it):
    e = np.unique(np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1), axis=0); k = np.maximum(np.bincount(e.ravel(), minlength=len(P)), 1)[:, None]
    for i in range(it):
        s = np.zeros_like(P); np.add.at(s, e[:, 0], P[e[:, 1]]); np.add.at(s, e[:, 1], P[e[:, 0]])
        P = P + (s / k - P) * w[:, None] * (.55 if i % 2 == 0 else -.4)
    return P


# ---- Noise and UV painting ----------------------------------------------------------------
_R = np.random.default_rng(11).random((32, 32, 32))
def noise(p):
    i = np.floor(p).astype(int); f = p - i; f = f * f * (3 - 2 * f); r = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1): r = r + _R[(i[:, 0] + a) % 32, (i[:, 1] + b) % 32, (i[:, 2] + c) % 32] * abs(1 - a - f[:, 0]) * abs(1 - b - f[:, 1]) * abs(1 - c - f[:, 2])
    return r
def bake(uv, tri_uv, size):
    """Which triangle, and where in it, each texel of the UV layout falls."""
    face = np.full((size, size), -1); bar = np.zeros((size, size, 3)); q = np.stack([uv[:, 0], 1 - uv[:, 1]], 1) * size - .5
    for k, t in enumerate(tri_uv):
        a, b, c = q[t]; lo = np.floor(np.minimum(np.minimum(a, b), c) - 1.5).astype(int); hi = np.ceil(np.maximum(np.maximum(a, b), c) + 1.5).astype(int); lo = np.maximum(lo, 0); hi = np.minimum(hi, size - 1)
        d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(d) < 1e-9 or (hi < lo).any(): continue
        x, y = np.meshgrid(np.arange(lo[0], hi[0] + 1), np.arange(lo[1], hi[1] + 1))
        v = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / d; w = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / d; u = 1 - v - w; m = np.minimum(np.minimum(u, v), w)
        e = 1.6 / max(np.sqrt(abs(d)), 1); s = face[lo[1]:hi[1] + 1, lo[0]:hi[0] + 1]; ok = (m > -1e-6) | ((m > -e) & (s < 0))
        s[ok] = k; bar[lo[1]:hi[1] + 1, lo[0]:hi[0] + 1][ok] = np.stack([u, v, w], -1)[ok]
    return face, bar
class Paint:
    """A UV layout with the body position under every texel."""
    def __init__(s, uv, tuv, T, P, W, size):
        s.size = size; f, b = bake(uv, tuv, size); s.on = f >= 0; t = T[f[s.on]]; b = b[s.on].astype(np.float32); s.t, s.b = t, b
        s.p = np.einsum('ij,ijk->ik', b, P[t]); s.a = arm_at(s.p, np.einsum('ij,ij->i', b, W[:, ARMS].sum(1)[t]))
    def field(s, v, off=0.):
        r = np.full((s.size, s.size) + v.shape[1:], off, float); r[s.on] = v; return r
BODY = None
def body_paint():
    global BODY
    if BODY is None: BODY = Paint(UV, BTU, BT, V0, W0, SIZE)
    return BODY
def webp(rgb, q, size=None):
    im = Image.fromarray(np.clip(rgb * 255 + .5, 0, 255).astype(np.uint8))
    if size: im = im.resize((size, size), Image.LANCZOS)
    f = io.BytesIO(); im.save(f, 'WEBP', quality=q, method=6); return f.getvalue()
def bump(h, k):
    """Height field to a tangent space normal map."""
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k; n = np.stack([-dx, dy, np.ones_like(h)], -1); return n / np.linalg.norm(n, axis=-1, keepdims=True) * .5 + .5
def blur(h, r):
    k = 2 * r + 1
    for ax in (0, 1):
        c = np.cumsum(np.concatenate([np.repeat(h.take([0], ax), r + 1, ax), h, np.repeat(h.take([-1], ax), r, ax)], ax), ax); n = h.shape[ax]
        h = (c.take(range(k, k + n), ax) - c.take(range(n), ax)) / k
    return h
hexrgb = lambda h: np.array([h >> 16 & 255, h >> 8 & 255, h & 255]) / 255


def neck_space(V):
    """Neck heights on this person, in the neutral figure's units, so collars run straight."""
    J = joints(V); n, h = B('neck'), B('head'); k = (J0[h, 1] - J0[n, 1]) / (J[h, 1] - J[n, 1]); return np.stack([(V[:, 1] - J[n, 1]) * k + J0[n, 1], (V[:, 2] - J[n, 2]) * k + J0[n, 2]], 1)
def suit_mask(kind, p, a, nk):
    """Signed distance style field in dm: positive is covered by the suit."""
    on = a > -1; x, y, z = abs(p[:, 0]), p[:, 1], p[:, 2]; ny, nz = nk[:, 0], nk[:, 1]
    if kind == 'full': return np.minimum(np.where(on, (1.9 - a) * 2.4, 9), np.minimum(np.where(on, 9, 6.12 - .22 * nz - ny), y + 7.25))
    if kind == 'spring': return np.minimum(np.where(on, (1.88 - a) * 2.4, 9), np.minimum(np.where(on, 9, 6.02 - .25 * nz - ny), y + 3.05))
    if kind == 'rash': return np.minimum(np.where(on, (.62 - a) * 2.6, 9), np.minimum(np.where(on, 9, 5.86 - .32 * nz - ny), y + .35))
    return np.full(len(p), -1.)
def seam(d, w=.022): return np.exp(-(d / w) ** 2)


def surf_skin(spec, V):
    """Diffuse, roughness and normal maps for one person's body, suit included."""
    bp = body_paint(); p, a = bp.p, bp.a
    img = np.asarray(Image.open(f"{A}textures/skin_{spec['skin']}.jpg").convert('RGB')).astype(float) / 255
    c = img[bp.on] ** 2.2 * np.array(spec.get('tone', (1, 1, 1))); lum = img.mean(-1)
    # Sun: forehead, nose, cheeks, shoulders and forearms take more of it
    n = noise(p * 1.7); sun = np.clip(step(5.0, 5.7, p[:, 1]) * .5 + step(.9, 1.5, p[:, 2]) * step(6.2, 7.0, p[:, 1]) * .5 + (a > .2) * .25, 0, 1) * (.7 + .6 * n)
    c = c * (1 - np.array([.05, .17, .2]) * spec.get('tan', .6) * sun[:, None])
    mott = noise(p * 14) * .6 + noise(p * 37) * .4 - .5; c = c * (1 + np.array([.10, .15, .15]) * mott[:, None])
    if spec.get('freckles'):
        fr = step(.62, .8, noise(p * 47) * .6 + noise(p * 71 + 5) * .4) * step(.3, .7, noise(p * 4 + 3)) * sun * spec['freckles']; c = c * (1 - fr[:, None] * np.array([.22, .42, .5]))
    if spec.get('beard'):
        x, y, z = abs(p[:, 0]), p[:, 1], p[:, 2]; jaw = np.interp(z, [.3, .6, 1.0, 1.35, 1.7], [7.0, 6.86, 6.68, 6.62, 6.6]); bd = np.maximum(step(0, .14, jaw - y) * step(5.95, 6.35, y - .25 * (z - .8)) * step(.18, .5, z), step(0, .06, 6.87 - y) * step(0, .04, y - 6.6) * step(.44, .3, x) * step(.9, 1.15, z))
        lip = step(.13, .08, abs(y - 6.605)) * step(.34, .28, x) * step(1.2, 1.3, z); bd = bd * (1 - lip) * spec['beard'] * (.45 + .75 * noise(p * [60, 22, 60])); c = c * (1 - bd[:, None]) + hexrgb(spec['beard_color']) ** 2.2 * bd[:, None]
    rough = .56 - .1 * step(.9, 1.5, p[:, 2]) * step(6.3, 7, p[:, 1]); h = (lum - blur(lum, 6))[bp.on] * .9 + noise(p * 60) * .05 + noise(p * 23) * .03
    s = spec.get('suit')
    if s:
        d = suit_mask(s['cut'], p, a, np.einsum('ij,ijk->ik', bp.b, neck_space(V)[bp.t])); m = step(-.012, .012, d); x, y, z = abs(p[:, 0]), p[:, 1], p[:, 2]; on = a > -1
        col = [hexrgb(q) ** 2.2 for q in s['colors']]; g = np.repeat(col[0][None], len(p), 0)
        # Panels: yoke, side stripe and forearm, joined with raised flatlock seams
        yoke = np.where(on, .55 - a, y - (4.55 + .28 * x)); side = np.where(on | (y < -7.3), -1., x - np.interp(y, [-7.3, -4.2, -2.8, -1.2, .2, 1.6, 3.4, 4.6], [1.62, 1.42, 1.5, 1.36, 1.16, .98, 1.2, 1.4])) if s.get('side') else np.full(len(p), -1.); cuff = np.where(on, a - 1.45, -1.); knee = np.where(on, -1., np.minimum(np.minimum(y + 5.15, -3.45 - y), z + .1)) if s['cut'] == 'full' else np.full(len(p), -1.)
        sm = np.zeros(len(p))
        for f, q in ((side, 1), (yoke, 2), (cuff, 1), (knee, 3)): t = step(-.01, .01, f)[:, None]; k = col[min(q, len(col) - 1)]; g = g * (1 - t) + k * t; sm = np.maximum(sm, seam(f) * (f > -.9))
        zipl = np.where((z < 0) & (y > 2.2) & ~on, x, 9.); zp = seam(zipl, .05); hem = seam(d - .06, .018)
        rib = noise(p * [9, 46, 9]) - .5; fold = noise(np.stack([p[:, 0] * 2.2 + y * .8, y * 6.5, z * 2.2], 1)) - .5; joint = np.where(on, np.exp(-((a - 1) / .22) ** 2) + np.exp(-(a / .22) ** 2) * .7, np.exp(-((y + 4.3) / .6) ** 2) + np.exp(-((y + .5) / .55) ** 2) * .8 + np.exp(-((y - 1.6) / .5) ** 2) * .4)
        g = g * (1 + .18 * (noise(p * 5)[:, None] - .5)) * (1 - .45 * np.maximum(sm, hem)[:, None]) * (1 - .6 * zp[:, None]) + .004
        gh = fold * (.10 + .55 * joint) + rib * .02 + np.maximum(sm, hem) * .16 * (.6 + .4 * np.sin((y + x) * 160)) + zp * .3 + noise(p * 90) * .03
        c = c * (1 - m[:, None]) + g * m[:, None]; rough = rough * (1 - m) + (.52 if s['cut'] != 'rash' else .74) * m; h = h * (1 - m) + gh * m + step(-.02, .03, d) * .25
    if spec.get('shorts'):
        u = step(-2.6, -2.5, p[:, 1]) * step(1.35, 1.2, p[:, 1]) * (a < 0); c = c * (1 - u[:, None]) + .02 * u[:, None]
    avg = c[::97].mean(0); D = bp.field(c, 0.); D[~bp.on] = avg; Hh = bp.field(h, 0.); R = bp.field(rough * np.ones(len(p)), .6)
    k = SIZE // 1024; Hh = Hh.reshape(1024, k, 1024, k).mean((1, 3)); mr = np.stack([np.ones_like(R), R, np.zeros_like(R)], -1)
    return webp(np.clip(D, 0, 1) ** (1 / 2.2), 84), webp(bump(Hh, 3.2), 82), webp(mr, 70, 512)


# ---- Geometry -----------------------------------------------------------------------------
class Mesh:
    def __init__(s, name, P, N, UV_, W, T, mat): s.name, s.P, s.N, s.UV, s.W, s.T, s.mat = name, P, N, UV_, W, T, mat
def weld(P, N, W, T, uv, tuv):
    """One vertex per position and UV pair."""
    key = T.ravel() * (len(uv) + 1) + tuv.ravel(); u, i, inv = np.unique(key, return_index=True, return_inverse=True); v = T.ravel()[i]
    q = uv[tuv.ravel()[i]]; return P[v], N[v], np.stack([q[:, 0], 1 - q[:, 1]], 1), W[v], inv.reshape(-1, 3)
def figure(spec):
    V = V0.copy(); sx, ag, mu, wt = spec['sex'], spec.get('age', 0), spec.get('muscle', 0), spec.get('weight', 0)
    tri = lambda x: dict(min=max(0, -x), average=1 - abs(x), max=max(0, x))
    for r, w in spec['race'].items(): morph(V, f'macrodetails/{r}-{sx}-young', w * (1 - ag)); morph(V, f'macrodetails/{r}-{sx}-old', w * ag)
    for g, gw in (('young', 1 - ag), ('old', ag)):
        for m, mw in tri(mu).items():
            for k, kw in tri(wt).items():
                w = gw * mw * kw
                if w < 1e-3: continue
                morph(V, f'macrodetails/universal-{sx}-{g}-{m}muscle-{k}weight', w)
                h = spec.get('height', 0); hn = f"macrodetails/height/{sx}-{g}-{m}muscle-{k}weight-{'max' if h > 0 else 'min'}height"; pn = f'macrodetails/proportions/{sx}-{g}-{m}muscle-{k}weight-idealproportions'
                if h and hn in TM['targets']: morph(V, hn, w * abs(h))
                if pn in TM['targets']: morph(V, pn, w * spec.get('ideal', .4))
    for k, w in spec.get('shape', {}).items(): morph(V, k, w)
    return V
def proxy(V, file):
    m, a = pack(file); r, w, o = a['refs'].reshape(-1, 3).astype(int), a['weights'].reshape(-1, 3), a['offsets'].reshape(-1, 3)
    sc = np.array([abs(V[i, k] - V[j, k]) / d for k, (i, j, d) in enumerate(m['scale'])])
    P = np.einsum('ij,ijk->ik', w, V[r]) + o * sc; P0 = np.einsum('ij,ijk->ik', w, V0[r]) + o; W = np.einsum('ij,ijk->ik', np.maximum(w, 0), W0[r]); W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
    n = a['faceSizes'].astype(int); fv, fu = a['faceVerts'].astype(int), a['faceUVs'].astype(int)
    if len(fv) == len(n) * 4: Q, U = fv.reshape(-1, 4), fu.reshape(-1, 4)
    else:
        at = np.cumsum(np.r_[0, n[:-1]]); g = lambda f: np.stack([f[at], f[at + 1], f[at + 2], np.where(n > 3, f[np.minimum(at + 3, len(f) - 1)], f[at + 2])], 1); Q, U = g(fv), g(fu)
    t, u = fan(Q), fan(U); ok = (t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2]); return P, P0, W, t[ok], u[ok], a['uvs'].reshape(-1, 2).astype(float), m
def parts_of(T, n):
    p = np.arange(n)
    def root(i):
        while p[i] != i: p[i] = p[p[i]]; i = p[i]
        return i
    for a, b, c in T.tolist():
        a, b, c = root(a), root(b), root(c); m = min(a, b, c); p[a] = p[b] = p[c] = m
    return np.array([root(i) for i in range(n)])
def tex(file, size, q=80, flat=False):
    im = Image.open(A + 'textures/' + file)
    if flat:  # keep the strands, let the material choose the colour
        r = np.asarray(im.convert('RGBA')).copy(); r[..., :3] = 235; im = Image.fromarray(r)
    im = im.convert('RGBA' if im.mode in ('P', 'RGBA', 'LA') else 'RGB').resize((size, size), Image.LANCZOS); f = io.BytesIO(); im.save(f, 'WEBP', quality=q, method=6, alpha_quality=85); return f.getvalue()

def shorts(V, body_pts, spec):
    """Boardshorts: the leg pattern of a pair of trousers, cut above the knee and let out at the hem."""
    P, P0, W, T, TU, uv, _ = proxy(V, 'proxies/outfit_male_casualsuit02.pack'); g = parts_of(T, len(P)); lo = {i: P0[g == i, 1].min() for i in np.unique(g)}; hi = {i: P0[g == i, 1].max() for i in np.unique(g)}
    ids = [i for i in lo if lo[i] < -5 and hi[i] < 3]; keep = np.isin(g[T[:, 0]], ids); T, TU = T[keep], TU[keep]
    hem = spec.get('hem', -3.7); J = joints(V); y0 = P0[:, 1]
    # A knee-length cut: slide the pattern below the crotch up so the cuff lands on the hem line
    f = y0 > hem - .45; ok = f[T].all(1); T, TU = T[ok], TU[ok]; low = f & (y0 < hem + .12); P[low, 1] += (hem - y0[low]) * .85; P0 = P0.copy(); P0[low, 1] = hem
    n = normals(P, T); fl = step(-.6, hem, y0); P = P + n * (.05 + .13 * fl)[:, None]
    for s, sg in (('L', 1), ('R', -1)):
        c = J[B('thigh' + s)] * .25 + J[B('shin' + s)] * .75; k = (P[:, 0] * sg > 0); d = P - c; P[k, 0] += d[k, 0] * .10 * fl[k]; P[k, 2] += d[k, 2] * .13 * fl[k]
    P = relax(P, T, np.where(f, .6, 0) * step(hem, hem + .5, y0), 6)
    # turn the hem and waist under so the cloth reads as cloth
    e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); eu = np.concatenate([TU[:, [0, 1]], TU[:, [1, 2]], TU[:, [2, 0]]]); have = {(a, b) for a, b in e.tolist()}; op = np.array([i for i, (a, b) in enumerate(e.tolist()) if (b, a) not in have])
    n = normals(P, T); m = len(P); inner = P - n * .07; inner[:, 1] += np.where(y0 < -1, .22, -.1); P = np.concatenate([P, inner]); P0 = np.concatenate([P0, P0]); W = np.concatenate([W, W]); a, b, ua, ub = e[op, 0], e[op, 1], eu[op, 0], eu[op, 1]
    T2 = np.concatenate([np.stack([b, a, a + m], 1), np.stack([b, a + m, b + m], 1)]); U2 = np.concatenate([np.stack([ub, ua, ua], 1), np.stack([ub, ua, ub], 1)]); N = np.concatenate([n, -n * .3 + [0, -.7, 0]]); N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    pt = Paint(uv, TU, T, P0[:m], W[:m], 1024); p = pt.p; x, y, z = abs(p[:, 0]), p[:, 1], p[:, 2]; c = [hexrgb(q) ** 2.2 for q in spec['colors']]; col = np.repeat(c[0][None], len(p), 0); th = np.arctan2(x - 1.0, z)
    def lay(m, k):
        nonlocal col; m = m[:, None]; col = col * (1 - m) + c[k] * m
    if spec['print'] == 'bands': [lay(step(-.01, .01, .16 - abs(y - yy)), k) for yy, k in ((-2.2, 1), (-2.65, 2), (-3.05, 1))]
    elif spec['print'] == 'wave': w = y + 2.1 + .28 * np.sin(x * 3.2 + z * 1.4) + .12 * np.sin(z * 5); lay(step(.01, -.01, w), 1); lay(step(-.01, .01, .05 - abs(w + .28)), 2)
    elif spec['print'] == 'side': lay(step(-.01, .01, x - 1.42), 1); lay(step(-.01, .01, .035 - abs(x - 1.42)), 2)
    fold = noise(np.stack([p[:, 0] * 2.4, y * 1.1, z * 2.4], 1) * 1.6) - .5; cr = noise(np.stack([p[:, 0] * 2, y * 5 + x * 2, z * 2], 1)) - .5; band = step(.02, -.02, abs(y - (hem + .16)) - .012) * .5 + seam(y - .95, .03); fly = seam(np.where((z > .5) & (y > -.3), x, 9), .03); wv = np.sin(p[:, 0] * 220) * np.sin(y * 220)
    col = col * (1 + .25 * fold[:, None]) * (1 - .5 * band[:, None]); h = fold * .9 + cr * .5 * step(-1.6, -.2, y) + band * -.2 + wv * .02
    # drawstring
    ds = seam(np.where((z > .4) & (y > .35) & (y < 1.0), abs(x - .1 - (1 - y) * .16), 9), .03); col = col * (1 - ds[:, None]) + .75 * ds[:, None]; h = h + ds * .4
    D = pt.field(col); D[~pt.on] = col.mean(0); H = pt.field(h)
    q = weld(P, N, W, np.concatenate([T, T2]), uv, np.concatenate([TU, U2])); return Mesh('shorts', *q[:4], q[4], dict(map=webp(np.clip(D, 0, 1) ** (1 / 2.2), 84), normal=webp(bump(H, 2.4), 80), rough=.82, double=True))

def build(name, spec):
    V = figure(spec); J = joints(V); T, TU = BT, BTU; body = V[:QUADS.max() + 1]; meshes = []; full = spec.get('suit')
    P = V.copy(); a = arm_at(V0, W0[:, ARMS].sum(1))
    if full:
        m = step(-.05, .16, suit_mask(full['cut'], V0, a, neck_space(V))); core = m * (W0[:, ARMS].sum(1) < .5) * step(-.9, .2, V0[:, 1]); P = relax(P, T, core * .9, 22); P = relax(P, T, m * .5, 4); P += normals(P, T) * (m * (.045 if full['cut'] != 'rash' else .03))[:, None]
    y = V0[:, 1]; keep = np.ones(len(T), bool)
    if spec.get('shorts'): hid = (y > -2.5) & (y < .15) & (a < 0); keep = ~hid[T].all(1)
    # The socket and mouth interior are never seen
    img = surf_skin(spec, V); N = normals(P, T); q = weld(P, N, W0, T[keep], UV, TU[keep]); meshes.append(Mesh('body', *q[:4], q[4], dict(map=img[0], normal=img[1], mr=img[2], rough=1.)))
    if spec.get('shorts'): meshes.append(shorts(V, body, spec['shorts']))
    def attach(nm, file, mat, push=0, solid=None):
        P, _, W, t, tu, uv, _m = proxy(V, file)
        if solid:  # drop the clear cornea shell
            al = np.asarray(Image.open(A + 'textures/' + solid).convert('RGBA'))[..., 3]; k = al.shape[0]; c = uv[tu].mean(1); ok = al[np.clip(((1 - c[:, 1]) * k).astype(int), 0, k - 1), np.clip((c[:, 0] * k).astype(int), 0, k - 1)] > 200; t, tu = t[ok], tu[ok]
        n = normals(P, t); q = weld(P + n * push, n, W, t, uv, tu); meshes.append(Mesh(nm, *q[:4], q[4], mat))
    attach('eyes', 'proxies/eyes_high-poly.pack', dict(map=tex(f"eyes_{spec['eyes']}.png", 512), rough=.08), solid=f"eyes_{spec['eyes']}.png")
    col = lambda h: list(hexrgb(h) ** 2.2)
    attach('brows', f"proxies/eyebrows_{spec['brows']}.pack", dict(map=tex(f"eyebrows_{spec['brows']}.png", 512, flat=True), color=col(spec['brow_color']), rough=.9, cut=.3, double=True), .004)
    attach('lashes', 'proxies/eyelashes_eyelashes01.pack', dict(map=tex('eyelashes_eyelashes01.png', 512), color=[.05, .035, .03], rough=.9, cut=.5, double=True))
    if spec.get('hair'):
        hf = 'hair_' + spec['hair']; attach('hair', f'proxies/{hf}.pack', dict(map=tex(hf + '_dye.png', 1024, 82), color=col(spec['hair_color']), rough=.5, cut=.42, double=True))
    floor = P[np.unique(T), 1].min(); return meshes, J, floor

def glb(path, name, meshes, J, floor):
    buf = bytearray(); views, acc, imgs, texs, mats, prims = [], [], [], [], [], []
    def view(b, target=None):
        while len(buf) % 4: buf.append(0)
        views.append(dict(buffer=0, byteOffset=len(buf), byteLength=len(b), **({'target': target} if target else {}))); buf.extend(b); return len(views) - 1
    def access(a, ct, ty, norm=False, target=34962, mm=False): acc.append(dict(bufferView=view(a.tobytes(), target), componentType=ct, count=len(a), type=ty, **({'normalized': True} if norm else {}), **({'min': a.min(0).tolist(), 'max': a.max(0).tolist()} if mm else {}))); return len(acc) - 1
    def texture(b): imgs.append(dict(bufferView=view(b), mimeType='image/webp')); texs.append(dict(sampler=0, extensions={'EXT_texture_webp': {'source': len(imgs) - 1}})); return {'index': len(texs) - 1}
    fix = lambda P: (P - [0, floor, 0]) * .1
    for m in meshes:
        i = np.argsort(-m.W, 1)[:, :4]; w = np.take_along_axis(m.W, i, 1); w /= np.maximum(w.sum(1, keepdims=True), 1e-9); wi = np.round(w * 255).astype(int); wi[:, 0] += 255 - wi.sum(1); i = np.where(wi > 0, i, 0)
        M = m.mat; pbr = dict(roughnessFactor=M.get('rough', 1), metallicFactor=0., baseColorTexture=texture(M['map']), baseColorFactor=[float(x) for x in M.get('color', [1, 1, 1])] + [1.])
        if 'mr' in M: pbr['metallicRoughnessTexture'] = texture(M['mr'])
        g = dict(name=m.name, pbrMetallicRoughness=pbr)
        if 'normal' in M: g['normalTexture'] = texture(M['normal'])
        if 'cut' in M: g.update(alphaMode='MASK', alphaCutoff=M['cut'])
        if M.get('double'): g['doubleSided'] = True
        mats.append(g); ix = m.T.ravel().astype(np.uint16 if len(m.P) < 65535 else np.uint32)
        prims.append(dict(name=m.name, primitives=[dict(material=len(mats) - 1, indices=access(ix, 5123 if ix.dtype == np.uint16 else 5125, 'SCALAR', target=34963), attributes=dict(POSITION=access(fix(m.P).astype(np.float32), 5126, 'VEC3', mm=True), NORMAL=access(m.N.astype(np.float32), 5126, 'VEC3'), TEXCOORD_0=access(m.UV.astype(np.float32), 5126, 'VEC2'), JOINTS_0=access(i.astype(np.uint8), 5121, 'VEC4'), WEIGHTS_0=access(wi.astype(np.uint8), 5121, 'VEC4', True)))]))
    Jm = fix(J); nodes = [dict(name=n, translation=(Jm[k] - (Jm[PARENT[k]] if PARENT[k] >= 0 else 0)).tolist()) for k, n in enumerate(BONES)]
    for k, p in enumerate(PARENT):
        if p >= 0: nodes[p].setdefault('children', []).append(k)
    ib = np.repeat(np.eye(4, dtype=np.float32)[None], len(BONES), 0); ib[:, 3, :3] = -Jm; ibm = access(ib.reshape(-1, 16), 5126, 'MAT4', target=None); k = len(nodes); nodes += [dict(name=p['name'], mesh=i, skin=0) for i, p in enumerate(prims)]; nodes.append(dict(name=name, children=[0] + list(range(k, k + len(prims)))))
    doc = dict(asset=dict(version='2.0', generator='groundswell surfers', copyright='CC0 1.0 source data'), scene=0, scenes=[dict(nodes=[len(nodes) - 1])], nodes=nodes, meshes=prims, skins=[dict(joints=list(range(len(BONES))), inverseBindMatrices=ibm, skeleton=0)], materials=mats, textures=texs, images=imgs, samplers=[dict(magFilter=9729, minFilter=9987)], accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(buf) + (-len(buf) % 4))], extensionsUsed=['EXT_texture_webp'], extensionsRequired=['EXT_texture_webp'])
    js = json.dumps(doc, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); buf.extend(b'\0' * (-len(buf) % 4))
    with open(path, 'wb') as f: f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(buf)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(buf), b'BIN\0') + buf)

if __name__ == '__main__':
    out = sys.argv[1]
    for k in sys.argv[2:] or PEOPLE:
        ms, J, floor = build(k, PEOPLE[k]); glb(f'{out}/{k}.glb', k, ms, J, floor); print(k, sum(len(m.T) for m in ms), 'triangles', os.path.getsize(f'{out}/{k}.glb') // 1024, 'KB', 'height', round(J[B('head')][1] * .1 - floor * .1 + .2, 2))
