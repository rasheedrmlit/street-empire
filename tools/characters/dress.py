from body import *
SKIN, TOP, BOT, SHOE, HAIR, EYE, INNER, GEAR, DARK, METAL, LASH = range(11)
C = np.concatenate
# ---- Fields (positive = keep) ---------------------------------------------
sleeve = lambda t: lambda B, W, A: np.where(A > -1, t - A, 1.)
above = lambda y, slope=0: lambda B, W, A: np.where((A > .15) & (B[:, 1] > -3), 1., B[:, 1] - y - slope * B[:, 2])
below = lambda y: lambda B, W, A: y - B[:, 1]
crew = lambda d=0: lambda B, W, A: np.where(A > .3, 1., (5.86 - d) + (B[:, 2] - .2) * -.42 - B[:, 1] + np.maximum(0, abs(B[:, 0]) - .5) * 1.5)
vneck = lambda y, w=.62: lambda B, W, A: np.where(B[:, 2] > .15, abs(B[:, 0]) - w * np.clip((B[:, 1] - y) / (5.7 - y), -1, 1.3), 1.)
tank = lambda B, W, A: np.where(A > .08, -1., 1.02 + .55 * sm(4.9, 3.6, B[:, 1]) - abs(B[:, 0]) + 2 * sm(4.4, 3.9, B[:, 1]))
strap = lambda B, W, A: np.where(A > .06, -.3, np.maximum(np.where(B[:, 2] > .2, 4.35, 4.0) + .5 * np.clip(abs(B[:, 0]) - .5, 0, .4) - B[:, 1], .22 - abs(abs(B[:, 0]) - .86 + .06 * (B[:, 1] - 5))))
nocrotch = lambda B, W, A: np.hypot(B[:, 0] / .95, np.maximum(0, -.42 - B[:, 1]) * 0 + (B[:, 1] + 1.6) / 1.12) - 1
def opening(y, w0=.12, w1=.85, bottom=.2):  # jacket front: closed below y, opening to a V above it
    return lambda B, W, A: np.where((B[:, 2] < .3) | (A > .25), 1., abs(B[:, 0]) - np.where(B[:, 1] > y, w0 + (w1 - w0) * np.clip((B[:, 1] - y) / (5.5 - y), 0, 1) ** .8, w0 + bottom * np.clip((y - B[:, 1]) / 3, 0, 1)))

# ---- Head -----------------------------------------------------------------
def hairline(B, hi=0):
    z = B[:, 2]; y = np.interp(z, [-.4, -.05, .2, .36, .52, .66, .8, 1.0, 1.2, 1.5], [6.62, 6.75, 7.45, 7.5, 7.15, 7.12, 7.62, 7.78, 7.93, 7.98]) + hi * sm(.6, 1.2, z)
    return B[:, 1] - y - .05 * abs(np.sin(B[:, 0] * 9))
def is_ear(B): return (abs(B[:, 0]) > .735) & (B[:, 1] < 7.52) & (B[:, 1] > 6.7) & (B[:, 2] > .02) & (B[:, 2] < .72)
def scalp(V, lvl=1, pad=-.3):
    m = take(V, ['body'], lambda c: (c[:, 1] > 6.3) & (hairline(c) > pad) & ~((abs(c[:, 0]) > .76) & (c[:, 1] < 7.5) & (c[:, 2] > .05) & (c[:, 2] < .75)))
    for _ in range(lvl): m = subdiv(m)
    return m
def shell(V, field, thick, mat, soft=2, lvl=1, tint=None, bump=0, freq=6, pad=-.3, hem=.03):
    m = scalp(V, lvl, pad); smooth(m, soft); T = tris(m.Q); n = normals(m.P, T); f = field(m.B); t = thick(m.B, f)
    if bump: t = t + bump * (ridge(m.B * freq) - .4 + .5 * (ridge(m.B * freq * 2.1) - .4)) * np.clip(t * 6, 0, 1)
    m.P = m.P + n * t[:, None]; X, T = clip(C([m.P, m.B, m.W], 1), T, f); P, B = X[:, :3], X[:, 3:6]; c = np.zeros((len(P), 4)); c[:, 2] = 1
    if tint: c[:, 0] = tint(B)
    if mat == HAIR: c[:, 1] = np.clip(field(B) / .35, 0, 1)
    n = normals(P, T); W = X[:, 6:]
    if hem:
        L = loops(T); b, inv = np.unique(L, return_inverse=True); L = inv.reshape(-1, 2); k = len(P); P2 = P[b] - n[b] * np.minimum(.12, np.maximum(hem, thick(B[b], f[:1] * 0 + 1) * .9))[:, None]
        P, n, W, T = C([P, P2]), C([n, n[b]]), C([W, W[b]]), C([T, np.stack([L[:, 1], b[L[:, 0]] * 0 + L[:, 0], L[:, 0]], 1)[:0], np.stack([b[L[:, 1]], b[L[:, 0]], L[:, 0] + k], 1), np.stack([b[L[:, 1]], L[:, 0] + k, L[:, 1] + k], 1)]); cc = c[b].copy(); cc[:, 2] = .4; c = C([c, cc])
    return Part(P, n, W, T, mat, c)
def hair(V, style):
    h = lambda B: hairline(B, .0)
    if style == 'short': return [shell(V, h, lambda B, f: .02 + .17 * sm(0, .5, f) + .07 * sm(7.7, 8.3, B[:, 1]) * sm(-.2, 1, B[:, 2]), HAIR, bump=.05, freq=9)]
    if style == 'fade': return [shell(V, lambda B: np.minimum(h(B), B[:, 1] - 7.82 + .14 * sm(.9, 0, B[:, 2])), lambda B, f: .02 + .2 * sm(0, .35, f), HAIR, bump=.05, freq=11)]
    if style == 'curls': return [shell(V, lambda B: np.minimum(h(B), B[:, 1] - 7.55), lambda B, f: .03 + .42 * sm(0, .35, f), HAIR, soft=5, bump=.2, freq=8, lvl=2)]
    if style == 'afro': return [shell(V, h, lambda B, f: .05 + .75 * sm(0, .55, f), HAIR, soft=8, bump=.1, freq=9, lvl=2)]
    if style == 'slick': return [shell(V, h, lambda B, f: .02 + .13 * sm(0, .4, f) + .1 * sm(7.8, 8.4, B[:, 1]), HAIR, bump=.02, freq=5)]
    if style in ('long', 'bob', 'bun', 'pony'):
        up = style in ('bun', 'pony'); out = [shell(V, h, lambda B, f: .02 + (.1 if up else .17) * sm(0, .35, f) + .05 * sm(7.8, 8.4, B[:, 1]), HAIR, bump=.02, freq=5)]
        if style == 'bun': out.append(ball(V, [0, 8.0, -.62], [.34, .32, .3], HAIR, 'Head', .05))
        if style == 'pony': out.append(tail_strand(V))
        if not up: out.append(curtain(V, 3.9 if style == 'long' else 6.25))
        return out
    return []
def wt(n, **b):
    W = np.zeros((n, len(BONES)))
    for k, w in b.items(): W[:, BI[k]] = w
    return W / np.maximum(W.sum(1, keepdims=True), 1e-9)
def near(V, p):  # carry a point given in base space onto the shaped body
    d = ((V0[:13380] - np.array(p)) ** 2).sum(1); i = np.argsort(d)[:12]; w = 1 / (d[i] + .02); return (V[i] - V0[i]).T @ w / w.sum() + np.array(p)
def ball(V, c, r, mat, bone, bump=0, seg=16):
    u, v = np.meshgrid(np.linspace(0, 2 * np.pi, seg * 2 + 1), np.linspace(0, np.pi, seg + 1)); n = np.stack([np.sin(v) * np.cos(u), np.cos(v), np.sin(v) * np.sin(u)], -1).reshape(-1, 3); i = np.arange(seg)[:, None] * (seg * 2 + 1) + np.arange(seg * 2)
    q = np.stack([i, i + 1, i + seg * 2 + 2, i + seg * 2 + 1], -1).reshape(-1, 4); P = near(V, c) + n * r * (1 + bump * (ridge(n * 3 + 5)[:, None] - .4)); cc = np.zeros((len(P), 4)); cc[:, 2] = 1; cc[:, 1] = 1; T = tris(q); return Part(P, normals(P, T) if 0 else n, wt(len(P), **{bone: 1}), T, mat, cc)
def curtain(V, yb, wave=1.):
    """Hair parted in the middle: it sweeps from the crown over the skull, past the temples, then falls."""
    nu, n1, n2 = 84, 20, 36; nv = n1 + n2; u = np.linspace(-1, 1, nu); C0 = near(V, [0, 7.35, .3]); Bd = V[:13380]
    H = V0[:13380]; k = (H[:, 1] > 6.7) & ~((abs(H[:, 0]) > .735) & (H[:, 1] < 7.55) & (H[:, 2] > 0) & (H[:, 2] < .75)); q = V[:13380][k] - C0; ql = np.linalg.norm(q, axis=1); qd = q / ql[:, None]
    def skull(d): w = np.exp(((d @ qd.T) - 1) * 60); return (w @ ql) / w.sum(1)
    P = np.zeros((nv, nu, 3)); lift = .2 + .03 * np.sin(u * 9)
    for j in range(n1):
        t = j / (n1 - 1); th = .06 + t * 1.6; lim = np.interp(t, [0, .3, .55, .8, 1], [3.05, 2.95, 2.55, 2.2, 2.02]); ph = u * lim
        d = np.stack([np.sin(th) * np.sin(ph), np.full(nu, np.cos(th)), -np.sin(th) * np.cos(ph)], 1); edge = 1 - .55 * sm(.86, 1, abs(u)); P[j] = C0 + d * (skull(d) + lift * edge * (.6 + .4 * sm(0, .35, t)))[:, None]
    ph = u * 2.02; end = P[n1 - 1].copy(); base = np.hypot(end[:, 0], end[:, 2] - C0[2]); yb_ = yb - .3 * np.cos(ph * 1.2) + .1 * np.sin(ph * 7)
    for j in range(n2):
        t = (j + 1) / n2; y = end[:, 1] + (yb_ - end[:, 1]) * t; r = base * (1 - .1 * sm(0, .35, t)) + (.1 * np.sin(t * 9 + u * 3) * t + .035 * np.sin(u * 40 + t * 5) * t) * wave; x = np.sin(ph) * r; z = C0[2] - np.cos(ph) * r
        for i in range(nu):  # rest on the shoulders and back
            s = Bd[(abs(Bd[:, 1] - y[i]) < .22) & (abs(Bd[:, 0]) < 1.9)]
            if len(s) and y[i] < 6.3:
                d = np.array([np.sin(ph[i]), -np.cos(ph[i])]); g = s[:, [0, 2]] - [0, .15]; a = abs(g @ [d[1], -d[0]]) < .22; e = (g @ d)[a]
                if len(e): R = min(e.max() + .26, 1.75 if abs(ph[i]) < 1 else 1.35); c = np.array([x[i], z[i] - .15]) @ d; x[i] += d[0] * max(0, R - c); z[i] += d[1] * max(0, R - c)
        P[n1 + j] = np.stack([x, y, z], -1)
    for _ in range(4): P[1:-1] = (P[:-2] + P[1:-1] * 2 + P[2:]) / 4; P[:, 1:-1] = (P[:, :-2] + P[:, 1:-1] * 2 + P[:, 2:]) / 4
    ph = u * 2.02; Hc = C0
    i = np.arange(nv - 1)[:, None] * nu + np.arange(nu - 1); q = np.stack([i, i + nu, i + nu + 1, i + 1], -1).reshape(-1, 4); P = P.reshape(-1, 3); T = tris(q); n = normals(P, T)
    if (n * (P - [0, 0, Hc[2]]))[:, [0, 2]].sum() < 0: T = T[:, ::-1]; n = -n
    s = ridge(np.stack([np.tile(ph, nv) * 7, P[:, 1] * .5, 0 * P[:, 1]], 1)); P = P + n * ((s - .4) * .13)[:, None]; n = normals(P, T); y = P[:, 1]
    W = np.zeros((len(P), len(BONES))); h = sm(5.4, 6.6, y); W[:, BI['Head']] = h; W[:, BI['Neck']] = (1 - h) * .35; W[:, BI['Spine2']] = (1 - h) * .65; k = len(P); L = loops(T)
    c = np.zeros((k, 4)); c[:, 2] = .75 + .25 * s; c[:, 1] = np.clip((1 - np.repeat(np.linspace(0, 1, nv), nu)) * 8, 0, 1) * np.clip((1 - abs(np.tile(u, nv))) * 14 + .25, 0, 1); c2 = c.copy(); c2[:, 2] = .35
    return Part(C([P, P - n * .1]), C([n, -n]), C([W, W]), C([T, T[:, ::-1] + k, np.stack([L[:, 1], L[:, 0], L[:, 0] + k], 1), np.stack([L[:, 1], L[:, 0] + k, L[:, 1] + k], 1)]), HAIR, C([c, c2]))
def tube(path, r, mat, W, seg=8, flat=1, c0=0):
    path = np.array(path, float); t = np.gradient(path, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); up = np.where(abs(t[:, [1]]) > .9, [[0, 0, 1.]], [[0, 1., 0]]); a = np.cross(t, up); a /= np.linalg.norm(a, axis=1, keepdims=True); b = np.cross(a, t); th = np.linspace(0, 2 * np.pi, seg + 1)[:-1]; r = np.broadcast_to(r, len(path))
    n = (a[:, None] * np.cos(th)[None, :, None] * flat + b[:, None] * np.sin(th)[None, :, None]); P = (path[:, None] + n * r[:, None, None]).reshape(-1, 3); m = len(path); i = np.arange(m - 1)[:, None] * seg + np.arange(seg); j = np.arange(m - 1)[:, None] * seg + (np.arange(seg) + 1) % seg
    T = tris(np.stack([i, j, j + seg, i + seg], -1).reshape(-1, 4)); n = n.reshape(-1, 3); n /= np.linalg.norm(n, axis=1, keepdims=True)
    if (normals(P, T) * n).sum() < 0: T = T[:, ::-1]
    c = np.zeros((len(P), 4)); c[:, 2] = 1; c[:, 0] = c0; c[:, 1] = mat == HAIR; return Part(P, n, np.repeat(W, seg, 0) if len(W) == m else np.repeat(W[:1], len(P), 0), T, mat, c)
def tail_strand(V):
    t = np.linspace(0, 1, 18); o = near(V, [0, 7.85, -.42]); p = np.stack([.1 * np.sin(t * 5), .1 * np.sin(t * 3) - 2.1 * t ** 1.3, -.55 * np.sin(np.minimum(t * 3, 1.8)) * .8 - .1 * t], 1) + o; W = np.zeros((18, len(BONES))); W[:, BI['Head']] = 1 - .6 * t; W[:, BI['Spine2']] = .6 * t; return tube(p, .06 + .2 * np.sin(np.pi * np.clip(t * .85 + .12, 0, 1)) ** .7, HAIR, W, 12)
def box(V, c, s, mat, bone, rot=0, bev=.18, c0=0):
    g = np.array([[x, y, z] for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)], float); q = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]; m = M(g, g, np.zeros((8, 1)), np.array(q)); hs = np.array(s) / 2
    P, Nn, T = [], [], []
    for f in q:
        p = g[f]; n = p.mean(0); inset = np.where(abs(n) > .5, 1, 1 - bev); k = len(P) * 4; P.append(p * inset); Nn.append(np.repeat(n[None], 4, 0)); T += [[k, k + 1, k + 2], [k, k + 2, k + 3]]
    P = C(P); Nn = C(Nn); T = np.array(T)
    if (np.cross(P[T[0, 1]] - P[T[0, 0]], P[T[0, 2]] - P[T[0, 0]]) @ Nn[T[0, 0]]) < 0: pass
    # bevel strips
    from itertools import combinations
    st = []
    for a, b in combinations(range(6), 2):
        sa, sb = q[a], q[b]; e = [v for v in sa if v in sb]
        if len(e) == 2: st.append([a * 4 + sa.index(e[0]), a * 4 + sa.index(e[1]), b * 4 + sb.index(e[1]), b * 4 + sb.index(e[0])])
    cr = [[a * 4 + q[a].index(v) for a in range(6) if v in q[a]] for v in range(8)]; T = C([T, tris(np.array(st)), np.array(cr)])
    ctr = P[T].mean(1); nn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); fl = (nn * ctr).sum(1) < 0; T[fl] = T[fl][:, ::-1]
    P = P * hs; R = np.array([[np.cos(rot), 0, np.sin(rot)], [0, 1, 0], [-np.sin(rot), 0, np.cos(rot)]]); cc = np.zeros((len(P), 4)); cc[:, 2] = 1; cc[:, 0] = c0; return Part(P @ R.T + (near(V, c) if V is not None else np.array(c)), Nn @ R.T, wt(len(P), **{bone: 1}), T, mat, cc)

# ---- Skin -----------------------------------------------------------------
def face_marks(B, bw=1.):
    x, y, z = abs(B[:, 0]), B[:, 1], B[:, 2]; front = sm(.9, 1.15, z)
    ym = 6.605; w = .33; k = np.clip(1 - (x / w) ** 2, 0, 1)
    top = ym + .125 * k ** .6 - .02 * np.exp(-(x / .05) ** 2); bot = ym - .135 * k ** .6
    lip = sm(0, .035, np.minimum(top - y, y - bot)) * (x < w) * front * sm(1.2, 1.3, z)
    a = np.clip((x - .12) / .47, 0, 1); by = 7.488 + .082 * np.sin(np.pi * (a * .78 + .03)) ** 1.3 - .05 * a; th = (.05 * (1 - .62 * a) + .01) * bw
    brow = sm(1.15, .55, abs(y - by) / th) * sm(.09, .15, x) * sm(.63, .54, x) * front
    jaw = np.interp(z, [.3, .6, 1.0, 1.35, 1.7], [7.0, 6.86, 6.68, 6.62, 6.60]); beard = sm(0, .1, jaw - y) * sm(5.95, 6.3, y - .25 * (z - .8)) * sm(.18, .5, z); mst = sm(0, .05, 6.86 - y) * sm(0, .04, y - 6.6) * sm(.42, .3, x) * front; beard = np.maximum(beard, mst) * (1 - lip)
    return lip, brow, beard
def skin(V, keep, scalpc=0., beard=0., fine=True, bw=1.):
    m = take(V, ['body'], lambda c: ~((abs(c[:, 0]) < .42) & (c[:, 1] > 6.42) & (c[:, 1] < 6.95) & (c[:, 2] < 1.15) & (c[:, 2] > .3)))
    if fine: # denser face so brows and lips have clean edges
        head = V0[F]; c = m.B[m.Q].mean(1); f = (c[:, 1] > 6.1) & (c[:, 2] > .55); a, b = M(m.P, m.B, m.W, m.Q[f]), m.Q[~f]
        s = subdiv(m); n4 = len(m.Q); s.Q = s.Q[np.tile(f, 4)]; X = C([m.P, m.B, m.W], 1); ed = np.unique(np.intersect1d(m.Q[f], b))
        # keep the seam vertices where they were so both halves meet
        n0 = len(m.P); s.P[ed] = m.P[ed]; e = np.stack([m.Q, np.roll(m.Q, -1, 1)], 2).reshape(-1, 2); u, inv, cnt = np.unique(np.sort(e, 1), axis=0, return_inverse=True, return_counts=True); infc = np.zeros(len(u), int); np.add.at(infc, inv.reshape(-1, 4)[f].ravel(), 1); se = np.where((infc == 1) & (cnt == 2))[0]; s.P[n0 + se] = m.P[u[se]].mean(1)
        P = C([s.P, m.P]); B = C([s.B, m.B]); W = C([s.W, m.W]); T = C([tris(s.Q), tris(b) + len(s.P)])
    else: P, B, W, T = m.P, m.B, m.W, tris(m.Q)
    # one normal per position so the join is invisible
    _, inv = np.unique(P.round(4), axis=0, return_inverse=True); inv = inv.ravel(); n = normals(P, T); q = np.zeros((inv.max() + 1, 3)); np.add.at(q, inv, n); n = q[inv]; n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    lip, brow, bd = face_marks(B, bw); hl = sm(-.07, .1, hairline(B)) * ~is_ear(B) * (B[:, 1] > 6.3); c = np.stack([lip, brow, np.ones(len(P)), np.maximum(bd * beard, hl * scalpc)], 1); A = arm_t(B, W); X = C([P, B, W, A[:, None], n, c], 1); k = 6 + len(BONES)
    X, T = clip(X, T, keep(X[:, 3:6], X[:, 6:k], X[:, k])); return Part(X[:, :3], X[:, k + 1:k + 4], X[:, 6:k], T, SKIN, X[:, k + 4:])
def eyes(V):
    out = []
    for s, sg in (('l', 1), ('r', -1)):
        m = take(V, [f'helper-{s}-eye']); m = subdiv(m); o = m.P.mean(0); d = m.P - o; R = np.linalg.norm(d, axis=1).max(); dn = d / np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-6); T = tris(m.Q); c = np.zeros((len(m.P), 4)); c[:, 2] = 1
        c[:, 0] = np.arccos(np.clip(dn[:, 2] * .999 + dn[:, 0] * .03 * -sg, -1, 1)) / 1.6; c[:, 1] = sm(.02, .16, o[1] + R * .55 - m.P[:, 1]); out.append(Part(m.P, normals(m.P, T), wt(len(m.P), Head=1), T, EYE, c))
        m = take(V, [f'helper-{s}-eyelashes-1', f'helper-{s}-eyelashes-2']); T = tris(m.Q); c = np.zeros((len(m.P), 4)); c[:, 2] = 1; m.P = o + (m.P - o) * [1, 1, 1]; r = np.linalg.norm(m.P - o, axis=1); m.P = o + (m.P - o) * (1 - .55 * sm(R * 1.05, R * 1.7, r))[:, None]; n = normals(m.P, T); k = len(m.P); out.append(Part(C([m.P, m.P]), C([n, -n]), C([wt(k, Head=1)] * 2), C([T, T[:, ::-1] + k]), LASH, C([c, c])))
    return out

# ---- Shoes ----------------------------------------------------------------
def shoes(V, kind='sneaker'):
    m = take(V, ['helper-tights'], lambda c: c[:, 1] < -7.0); m = subdiv(m); smooth(m, 3); T = tris(m.Q); n = normals(m.P, T); m.P = m.P + n * .07; fl = V[13379 if 0 else F[(G == 0)]][:, :, 1].min() - .05
    h = m.P[:, 1] - fl; low = sm(.42, .1, h)[:, None]; J = joints(V); side = np.where(m.B[:, 0] > 0, 0, 1); ctr = np.array([J[BI['LeftFoot']] * .5 + J[BI['LeftToeBase']] * .5, J[BI['RightFoot']] * .5 + J[BI['RightToeBase']] * .5])[side]
    d = m.P - ctr; d[:, 1] = 0; m.P = m.P + d / np.maximum(np.linalg.norm(d, axis=1, keepdims=True), .2) * .06 * low; m.P[:, 1] = np.where(h < .2, fl - .12 + .0 * h, m.P[:, 1] - .12 * sm(.6, .2, h)); toe = sm(.7, 1.6, m.B[:, 2]); m.P[:, 1] = np.maximum(m.P[:, 1], fl - .12)
    X, T = clip(C([m.P, m.B, m.W], 1), T, {'sneaker': -7.42, 'boot': -7.05, 'dress': -7.5}[kind] - m.B[:, 1] + 0 * h); P = X[:, :3]; n = normals(P, T); c = np.zeros((len(P), 4)); c[:, 2] = 1; c[:, 0] = sm(.32, .24, P[:, 1] - (fl - .12)); c[:, 1] = np.clip((X[:, 5] + .75) / 3.2, 0, 1); c[:, 3] = np.clip(abs(abs(X[:, 3]) - 2.12) / .6, 0, 1); return Part(P, n, X[:, 6:], T, SHOE, c), fl - .12
