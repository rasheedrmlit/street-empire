"""Dresses the CC0 body: garments, shoes, hair and kit are cut from its surface and reshaped."""
from mh import *
V0, T0, F, FT, G, N = load_obj()
RIG = json.load(open(f'{ROOT}/rigs/standard/rig.mixamo.json'))['bones']
_w = json.load(open(f'{ROOT}/rigs/standard/weights.mixamo.json'))['weights']
def order():
    out = []
    def go(b): out.append(b); [go(c) for c in sorted(RIG) if RIG[c]['parent'] == b]
    go(next(b for b in RIG if not RIG[b]['parent'])); return out
BONES = order(); BI = {b.split(':')[1]: i for i, b in enumerate(BONES)}
PARENT = [BONES.index(RIG[b]['parent']) if RIG[b]['parent'] else -1 for b in BONES]
W0 = np.zeros((len(V0), len(BONES)))
for b, l in _w.items():
    if b in BONES and l: a = np.array(l); W0[a[:, 0].astype(int), BONES.index(b)] = a[:, 1]
W0 /= np.maximum(W0.sum(1, keepdims=True), 1e-6)
def spot(V, h):
    if h['strategy'] == 'CUBE': return V[np.unique(F[G == N.index(h['cube_name'])])].mean(0)
    return V[h['vertex_indices'] if 'vertex_indices' in h else [h['vertex_index']]].mean(0)
def joints(V): return np.array([spot(V, RIG[b]['head']) for b in BONES])
def tail(V, b): return spot(V, RIG['mixamorig:' + b]['tail'])
J0 = joints(V0)
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
rng = np.random.default_rng(7); _P = rng.random((64, 64, 64))
def noise(p):
    i = np.floor(p).astype(int); f = p - i; f = f * f * (3 - 2 * f); r = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                r = r + _P[(i[:, 0] + dx) % 64, (i[:, 1] + dy) % 64, (i[:, 2] + dz) % 64] * abs(1 - dx - f[:, 0]) * abs(1 - dy - f[:, 1]) * abs(1 - dz - f[:, 2])
    return r
ridge = lambda p: (1 - abs(2 * noise(p) - 1)) ** 2

# ---- People ---------------------------------------------------------------
def person(sex='male', race=(1, 0, 0), age=0.0, muscle=0.0, weight=0.0, height=0.0, face=None):
    V = V0.copy()
    for r, w in zip(('caucasian', 'african', 'asian'), race):
        add(V, f'macrodetails/{r}-{sex}-young', w * (1 - age)); add(V, f'macrodetails/{r}-{sex}-old', w * age)
    tri = lambda x: {'min': max(0, -x), 'average': 1 - abs(x), 'max': max(0, x)}
    for ag, aw in (('young', 1 - age), ('old', age)):
        for m, mw in tri(muscle).items():
            for k, kw in tri(weight).items():
                w = aw * mw * kw
                if w > 1e-3:
                    add(V, f'macrodetails/universal-{sex}-{ag}-{m}muscle-{k}weight', w)
                    if height: add(V, f"macrodetails/height/{sex}-{ag}-{m}muscle-{k}weight-{'max' if height > 0 else 'min'}height", w * abs(height))
    for k, w in (face or {}).items():
        if '*' in k: add(V, k.replace('*', 'l'), w); add(V, k.replace('*', 'r'), w)
        else: add(V, k, w)
    # At ease: brows up and level, corners of the mouth lifted, eyes open
    for k, w in (('eyebrows/eyebrows-trans-up', .15), ('eyebrows/eyebrows-angle-up', .12), ('mouth/mouth-angles-up', .5 if sex == 'female' else .35), ('eyes/l-eye-height2-incr', .25), ('eyes/r-eye-height2-incr', .25)): add(V, k, w)
    # Narrower shoulders for men, and a slightly larger head: clothes add bulk that bare bodies do not have
    k = sm(3.2, 4.6, V0[:, 1]) if sex == 'male' else 0 * V0[:, 1]; V[:, 0] *= 1 - .055 * k
    h = sm(5.9, 6.7, V0[:, 1]) * (abs(V0[:, 0]) < 1.6); o = np.array([0, 6.3, .2]); V += (V - o) * (.045 * h)[:, None]
    return V

# ---- Mesh tools -----------------------------------------------------------
class M:
    """Quad mesh with positions P, untouched base positions B, bone weights W."""
    def __init__(s, P, B, W, Q): s.P, s.B, s.W, s.Q = P, B, W, Q
    def copy(s): return M(s.P.copy(), s.B.copy(), s.W.copy(), s.Q.copy())
def take(V, groups, face=None):
    q = F[np.isin(G, [N.index(g) for g in groups])]
    if face is not None: q = q[face(V0[q].mean(1))]
    u, inv = np.unique(q, return_inverse=True); return M(V[u].copy(), V0[u].copy(), W0[u].copy(), inv.reshape(q.shape))
def edges(Q):
    e = np.stack([Q, np.roll(Q, -1, 1)], 2).reshape(-1, 2); e = e[e[:, 0] != e[:, 1]]
    u, inv, c = np.unique(np.sort(e, 1), axis=0, return_inverse=True, return_counts=True); return u, inv, c
def subdiv(m):
    Q = m.Q; n = len(m.P); e = np.stack([Q, np.roll(Q, -1, 1)], 2).reshape(-1, 2)
    u, inv, c = np.unique(np.sort(e, 1), axis=0, return_inverse=True, return_counts=True); inv = inv.reshape(-1, 4)
    X = np.concatenate([m.P, m.B, m.W], 1); fp = X[Q].mean(1); mid = X[u].mean(1)
    fs = np.zeros_like(mid); np.add.at(fs, inv.ravel(), np.repeat(fp, 4, 0)); bd = c == 1
    ep = np.where(bd[:, None], mid, (mid * 2 + fs / np.maximum(c, 1)[:, None] * 2) / 4)
    val = np.bincount(Q.ravel(), minlength=n)[:, None]; Fs = np.zeros_like(X); np.add.at(Fs, Q.ravel(), np.repeat(fp, 4, 0)); Fs /= np.maximum(val, 1)
    Rs = np.zeros_like(X); ec = np.bincount(u.ravel(), minlength=n)[:, None]; np.add.at(Rs, u.ravel(), np.repeat(mid, 2, 0)); Rs /= np.maximum(ec, 1)
    vp = (Fs + 2 * Rs + (val - 3) * X) / np.maximum(val, 1)
    b = np.unique(u[bd]); 
    if len(b): s = np.zeros_like(X); k = np.zeros(n); np.add.at(s, u[bd].ravel(), np.repeat(mid[bd], 2, 0)); np.add.at(k, u[bd].ravel(), 1); vp[b] = X[b] * .5 + s[b] / k[b][:, None] * .5
    vp = np.where(val < 3, np.where(np.isin(np.arange(n), b)[:, None], vp, X), vp)
    E = n + inv; C = n + len(u) + np.arange(len(Q))
    q = np.concatenate([np.stack([Q[:, i], E[:, i], C, E[:, i - 1]], 1) for i in range(4)])
    X = np.concatenate([vp, ep, fp]); return M(X[:, :3], X[:, 3:6], X[:, 6:], q)
def tris(Q):
    t = np.concatenate([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]]) if Q.shape[1] == 4 else Q
    return t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
def normals(P, T):
    n = np.zeros_like(P); f = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    for i in range(3): np.add.at(n, T[:, i], f)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
def smooth(m, it, lam=.5, w=None):
    u, _, c = edges(m.Q); k = np.bincount(u.ravel(), minlength=len(m.P))[:, None]; b = np.unique(u[c == 1])
    for _ in range(it):
        s = np.zeros_like(m.P); np.add.at(s, u[:, 0], m.P[u[:, 1]]); np.add.at(s, u[:, 1], m.P[u[:, 0]]); d = (s / np.maximum(k, 1) - m.P) * lam
        d[b] = 0
        m.P = m.P + (d if w is None else d * w[:, None])
    return m
def clip(X, T, f):
    """Cut triangles along f = 0, keeping f > 0. X is any per-vertex data."""
    s = f > 0; k = s[T].sum(1); out = [T[k == 3]]; new = []; idx = {}; n = len(X)
    def cut(a, b):
        key = (min(a, b), max(a, b))
        if key not in idx: t = f[a] / (f[a] - f[b]); new.append(X[a] + (X[b] - X[a]) * t); idx[key] = n + len(new) - 1
        return idx[key]
    ex = []
    for t in T[(k == 1) | (k == 2)]:
        i = [j for j in range(3) if s[t[j]] == (s[t].sum() == 1)][0]; a, b, c = t[i], t[(i + 1) % 3], t[(i + 2) % 3]; ab, ac = cut(a, b), cut(a, c)
        if s[a]: ex.append([a, ab, ac])
        else: ex += [[ab, b, c], [ab, c, ac]]
    if ex: out.append(np.array(ex))
    T = np.concatenate(out); X = np.concatenate([X, np.array(new)]) if new else X
    u, inv = np.unique(T, return_inverse=True); return X[u], inv.reshape(-1, 3)
def loops(T):
    e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); h = {(a, b) for a, b in e.tolist()}; return np.array([x for x in h if (x[1], x[0]) not in h])

# ---- Body coordinates, measured on the untouched base so every shape shares them ---------
SH, EL, WR = J0[BI['LeftArm']], J0[BI['LeftForeArm']], J0[BI['LeftHand']]
ARM = [BI[b] for b in BI if b.startswith('Left') and ('Arm' in b or 'Hand' in b)] ; ARM += [BI['Right' + b.split(':')[1][4:]] for b in [BONES[i] for i in ARM]]
HEAD = [BI['Head'], BI['Neck']]
def arm_t(B, W):
    p = B.copy(); p[:, 0] = abs(p[:, 0]); a = (p - SH) @ (EL - SH) / ((EL - SH) @ (EL - SH)); b = (p - EL) @ (WR - EL) / ((WR - EL) @ (WR - EL))
    return np.where(W[:, ARM].sum(1) > .06, np.where(a < 1, a, 1 + np.maximum(b, 0)), -1)

class Part:
    def __init__(s, P, Nn, W, T, mat, c=None): s.P, s.N, s.W, s.T, s.mat, s.c = P, Nn, W, T, mat, (np.zeros((len(P), 4)) if c is None else c)

def trim(P, T, it=14):
    """Even out cut edges so hems and necklines run in clean curves."""
    P = P.copy(); u, first = np.unique(np.round(P, 4), axis=0, return_inverse=True); first = first.reshape(-1); T = first[T]; e = np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1); e = e[e[:, 0] != e[:, 1]]; e, n = np.unique(e, axis=0, return_counts=True); e = e[n == 1]
    if not len(e): return P
    Q = u.copy(); d = np.bincount(e.ravel(), minlength=len(Q)); on = d == 2
    for k in range(it):
        s = np.zeros_like(Q); np.add.at(s, e[:, 0], Q[e[:, 1]]); np.add.at(s, e[:, 1], Q[e[:, 0]]); m = s[on] / 2 - Q[on]; Q[on] += m * (.6 if k % 2 == 0 else -.5)
    return Q[first]
def garment(V, keep, mat, ease=.08, soft=4, hang=0, legs=0, fold=1, lvl=1, src=('helper-tights',), hem=.05, extra=None, shade=None, lift=0):
    """keep: fields over (B, W, arm); positive means cloth. ease: gap to the body in dm."""
    m = take(V, src)
    for _ in range(lvl): m = subdiv(m)
    smooth(m, soft * (2 if lvl > 1 else 1)); A = arm_t(m.B, m.W); B = m.B; T = tris(m.Q); n = normals(m.P, T); torso = m.W[:, ARM].sum(1)
    e = np.full(len(B), float(ease)) if np.isscalar(ease) else ease(B, m.W, A); m.P = m.P + n * e[:, None]
    if hang: drape(m, hang, 1 - sm(.1, .5, torso))
    if legs: straight(m, V, legs)
    if fold: m.P = m.P + normals(m.P, T) * (creases(B, m.W, A) * fold)[:, None]
    if extra: extra(m, A)
    if lift: m.P = m.P + normals(m.P, T) * lift
    X = np.concatenate([m.P, m.B, m.W, A[:, None]], 1)
    for k in (keep if isinstance(keep, (list, tuple)) else [keep]):
        X, T = clip(X, T, k(X[:, 3:6], X[:, 6:-1], X[:, -1]))
    P, W = trim(X[:, :3], T), X[:, 6:-1]; n = normals(P, T); c = np.zeros((len(P), 4)); c[:, 2] = 1
    if shade: c[:, 0] = shade(X[:, 3:6], X[:, -1])
    if hem:  # turn the edge under so cloth has thickness
        L = loops(T)
        if len(L):
            b, inv = np.unique(L, return_inverse=True); L = inv.reshape(-1, 2); k = len(P); a = k + len(b); inn = P[b] - n[b] * hem
            P = np.concatenate([P, P[b], inn]); n0 = n; ed = np.zeros((len(b), 3))
            ctr = np.array([P[t].mean(0) for t in T]); vt = np.zeros((len(P), 3)); ct = np.zeros(len(P))
            for i in range(3): np.add.at(vt, T[:, i], ctr); np.add.at(ct, T[:, i], 1)
            ed = P[b] - vt[b] / np.maximum(ct[b], 1)[:, None]; ed /= np.maximum(np.linalg.norm(ed, axis=1, keepdims=True), 1e-9)
            n = np.concatenate([n0, ed, ed]); W = np.concatenate([W, W[b], W[b]]); cc = c[b].copy(); c2 = cc.copy(); c2[:, 2] = .35; c = np.concatenate([c, cc, c2])
            T = np.concatenate([T, np.stack([L[:, 1] + k, L[:, 0] + k, L[:, 0] + a], 1), np.stack([L[:, 1] + k, L[:, 0] + a, L[:, 1] + a], 1)])
    return Part(P, n, W, T, mat, c)

def creases(B, W, A):
    leg = sm(-.4, -1.2, B[:, 1]); arm = (A > .1).astype(float); x = abs(B[:, 0])
    knee = np.exp(-((B[:, 1] + 4.25) / .75) ** 2); ank = np.exp(-((B[:, 1] + 7.4) / .55) ** 2); hip = np.exp(-((B[:, 1] + .7) / .6) ** 2)
    el = np.exp(-((A - 1) / .28) ** 2) * arm; cuff = np.exp(-((A - 1.85) / .16) ** 2) * arm; pit = np.exp(-(((x - 1.55) / .5) ** 2 + ((B[:, 1] - 4.2) / .7) ** 2)); waist = np.exp(-((B[:, 1] - 1.1) / .8) ** 2) * (1 - arm)
    k = B * [1.1, 3.1, 1.1] + [0, 0, 0]; q = k.copy(); q[:, 1] += 1.2 * x + .8 * B[:, 2]
    r = ridge(q) - .4; r2 = ridge(q * 1.9 + 7) - .4; long = ridge(B * [2.2, .35, 2.2] + 3) - .4
    return (r * .7 + r2 * .35) * (.03 + .13 * knee * leg + .2 * ank * leg + .09 * hip + .13 * el + .13 * cuff + .1 * pit + .07 * waist) + long * .05 * (1 - leg) * sm(4.5, 2, B[:, 1]) * (1 - arm)

def drape(m, k, w):
    """Cloth falls straight from whatever it last touched instead of hugging the waist."""
    P = m.P; ys = np.linspace(4.6, -1.6, 50); s = w > .3
    # Heights are matched on the base body, radii on the shaped one.
    zc = P[s][:, 2].mean(); th = np.arctan2(P[:, 0], P[:, 2] - zc); r = np.hypot(P[:, 0], P[:, 2] - zc)
    ni = 48; ti = ((th + np.pi) / (2 * np.pi) * ni).astype(int) % ni; yi = np.clip(((4.6 - m.B[:, 1]) / 6.2 * 50).astype(int), 0, 49); R = np.zeros((50, ni))
    np.maximum.at(R, (yi[s], ti[s]), r[s])
    for i in range(50):
        z = R[i] == 0
        if z.all(): R[i] = R[i - 1] if i else 1
        elif z.any(): o = np.where(~z)[0]; R[i][z] = np.interp(np.where(z)[0], np.r_[o - ni, o, o + ni], np.r_[R[i][o]] .tolist() * 3)
    D = R.copy()
    for i in range(1, 50): D[i] = np.maximum(R[i], D[i - 1] - .012 / max(k, .2))
    for _ in range(4): D = (D + np.roll(D, 1, 1) + np.roll(D, -1, 1)) / 3; D[1:-1] = (D[:-2] + D[1:-1] * 2 + D[2:]) / 4
    fy = np.clip((4.6 - m.B[:, 1]) / 6.2 * 50 - .5, 0, 48.99); ft = (th + np.pi) / (2 * np.pi) * ni - .5; y0 = fy.astype(int); t0 = np.floor(ft).astype(int); a, b = fy - y0, ft - t0
    d = (D[y0, t0 % ni] * (1 - b) + D[y0, (t0 + 1) % ni] * b) * (1 - a) + (D[y0 + 1, t0 % ni] * (1 - b) + D[y0 + 1, (t0 + 1) % ni] * b) * a
    want = r + np.maximum(0, d - r) * min(k, 1) * w * sm(4.6, 3.6, m.B[:, 1]); f = want / np.maximum(r, 1e-6); m.P[:, 0] *= f; m.P[:, 2] = zc + (P[:, 2] - zc) * f

def straight(m, V, width):
    J = joints(V)
    for s, sg in (('Left', 1), ('Right', -1)):
        a, k, f = J[BI[s + 'UpLeg']], J[BI[s + 'Leg']], J[BI[s + 'Foot']]; on = (m.B[:, 0] * sg > 0) & (m.B[:, 1] < -1.2); P = m.P[on]; y = P[:, 1]
        cx = np.where(y > k[1], np.interp(y, [k[1], a[1]], [k[0], a[0]]), np.interp(y, [f[1], k[1]], [f[0], k[0]])); cz = np.where(y > k[1], np.interp(y, [k[1], a[1]], [k[2], a[2]]), np.interp(y, [f[1], k[1]], [f[2], k[2]]))
        dx, dz = P[:, 0] - cx, P[:, 2] - cz; r = np.hypot(dx, dz); by = m.B[on][:, 1]; rm = width * np.interp(by, [-7.8, -4.3, -1.2], [.72, .78, .8]); w = sm(-1.4, -3, by); q = np.sqrt(np.maximum(r, 0) ** 2 + 0)
        nr = r + np.maximum(0, np.log(np.exp(8 * r) + np.exp(8 * rm)) / 8 - r) * w; P[:, 0] = cx + dx * nr / np.maximum(r, 1e-6); P[:, 2] = cz + dz * nr / np.maximum(r, 1e-6); m.P[on] = P
