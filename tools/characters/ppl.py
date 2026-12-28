from dress import *
def chain(V, top, r=.03, drop=.95):
    a = np.linspace(-np.pi, np.pi, 81); Q = top.P; n = top.N if top.N is not None else normals(Q, tris(take(V, ['helper-tights']).Q)); ok = (Q[:, 1] > 4) & (Q[:, 1] < 6.6) & (abs(Q[:, 0]) < 1.2); Q, n = Q[ok], n[ok]; b = .5 + .5 * np.cos(a)
    p = np.stack([.66 * np.sin(a) * (1 - .1 * b), 5.95 + near(V, [0, 5.7, .72])[1] - 5.7 - drop * b ** 1.5, -.35 + 1.75 * b], 1)
    for _ in range(4):
        d = ((p[:, None] - Q[None]) ** 2).sum(2); i = np.argsort(d, 1)[:, :6]; w = 1 / (np.take_along_axis(d, i, 1) + .004); w /= w.sum(1, keepdims=True); s0 = (Q[i] * w[..., None]).sum(1); m = (n[i] * w[..., None]).sum(1); m /= np.linalg.norm(m, axis=1, keepdims=True); p = p + m * (r * 1.3 - ((p - s0) * m).sum(1))[:, None]
        for _ in range(2): p[1:-1] = (p[:-2] + p[1:-1] * 2 + p[2:]) / 4
    return tube(p, r, METAL, np.repeat(wt(1, Spine2=.75, Neck=.25), 81, 0), 6)
def cap(V, back=False):
    f = lambda B: B[:, 1] - 7.72 + .12 * (B[:, 2] - .4) * 0 - .1 * sm(.6, 1.4, B[:, 2]); s = shell(V, f, lambda B, k: .12 + .12 * sm(0, .6, k), GEAR, soft=14, pad=-1.2, hem=.06); 
    u = np.linspace(-1.15, 1.15, 25); v = np.linspace(0, 1, 8); o = near(V, [0, 7.72, .4]); g = []; sg = -1 if back else 1
    for t in v:
        for a in u: r = .86 + 0 * t; g.append([np.sin(a) * (.8 + .06 * t), .1 - .32 * t * t * .5 - .16 * (a ** 2) * (.35 + t * .5), sg * (np.cos(a) * (.98 + .75 * t * np.cos(a * .9)))])
    P = np.array(g) + o; i = np.arange(7)[:, None] * 25 + np.arange(24); T = tris(np.stack([i, i + 1, i + 26, i + 25], -1).reshape(-1, 4)); n = normals(P, T); sgn = 1 if n[:, 1].sum() > 0 else -1; n *= sgn; T = T if sgn > 0 else T[:, ::-1]; k = len(P); c = np.zeros((k, 4)); c[:, 2] = 1; L = loops(T)
    return [s, Part(C([P + n * .025, P - n * .025]), C([n, -n]), wt(2 * k, Head=1), C([T, T[:, ::-1] + k, np.stack([L[:, 1], L[:, 0], L[:, 0] + k], 1), np.stack([L[:, 1], L[:, 0] + k, L[:, 1] + k], 1)]), GEAR, C([c, c]))]
beanie = lambda V: [shell(V, lambda B: B[:, 1] - 7.62 + .25 * sm(.7, 0, B[:, 2]), lambda B, k: .13 + .1 * sm(.5, .9, k) + .05 * sm(.32, .28, k), GEAR, soft=14, pad=-1.2, hem=.06, tint=lambda B: 0 * B[:, 0] + .5)]
helmet = lambda V: [shell(V, lambda B: B[:, 1] - np.interp(B[:, 2], [-.4, .1, .3, .8, 1.0, 1.5], [6.95, 6.95, 7.05, 7.1, 7.75, 7.78]), lambda B, k: .26 + .05 * sm(0, .5, k), GEAR, soft=30, pad=-1.6, hem=.12)]
def shades(V):
    out = []; e = {1: take(V, ['helper-l-eye']).P.mean(0), -1: take(V, ['helper-r-eye']).P.mean(0)}; W1 = wt(1, Head=1)
    for sg in (1, -1):
        u, v = np.meshgrid(np.linspace(-1, 1, 13), np.linspace(-1, 1, 9)); x = u * .285 * (1 - .12 * v ** 2 * (v < 0)); y = v * .19 * (1 - .22 * np.abs(u) ** 3); P = np.stack([x + sg * .33, y + 7.27, 0 * x], -1).reshape(-1, 3); P[:, 1] += e[1][1] - 7.285; P[:, 2] = e[1][2] + .37 - .36 * (abs(P[:, 0]) / .62) ** 2.4 - .04 * v.ravel() ** 2; i = np.arange(8)[:, None] * 13 + np.arange(12); T = tris(np.stack([i, i + 1, i + 14, i + 13], -1).reshape(-1, 4)); n = normals(P, T); 
        if n[:, 2].sum() < 0: n = -n; T = T[:, ::-1]
        k = len(P); c = np.zeros((2 * k, 4)); c[:, 2] = 1; out.append(Part(C([P, P - n * .03]), C([n, -n]), wt(2 * k, Head=1), C([T, T[:, ::-1] + k]), DARK, c))
        a = [[sg * .6, e[1][1] + .1, e[1][2] + .0], [sg * .77, e[1][1] + .1, e[1][2] - .3], [sg * .84, e[1][1] + .07, e[1][2] - .75], [sg * .85, e[1][1] - .02, e[1][2] - 1.02]]; out.append(tube(a, .024, DARK, np.repeat(W1, 4, 0), 6))
    out.append(tube([[-.09, e[1][1] + .06, e[1][2] + .37], [0, e[1][1] + .09, e[1][2] + .39], [.09, e[1][1] + .06, e[1][2] + .37]], .022, DARK, np.repeat(W1, 3, 0), 6)); return out
def collar(V, m0, h, flare, mat, y=5.72, gap=.1, thick=.05, c0=0, wide=0):
    """Stand or turn-down collar swept round the neck, open at the front."""
    y += near(V, [0, 5.7, .72])[1] - 5.7; n = 40; a = np.linspace(gap, 2 * np.pi - gap, n); rows = []; Q = m0; prof = [(0, 0), (h * .5, .02), (h, .04)] + ([(h * .75, .04 + flare * .6), (h * .1, .04 + flare)] if flare else [])
    base = []
    for t in a:
        d = np.array([np.sin(t), np.cos(t)]); q = Q[(abs(Q[:, 1] - (y - .42 * (np.cos(t) * .55))) < .2) & (abs(Q[:, 0]) < 1.1)]; r = (q[:, [0, 2]] - [0, .12]) @ d; s = abs((q[:, [0, 2]] - [0, .12]) @ [d[1], -d[0]]) < .15; r = r[s & (r > .2)]; base.append(np.clip(np.median(r) if len(r) else .6, .5, .85))
    base = np.array(base); 
    for _ in range(6): base[1:-1] = (base[:-2] + base[1:-1] * 2 + base[2:]) / 4
    ed = np.minimum(a, 2 * np.pi - a) - gap; tp = 1 if wide else .25 + .75 * np.sqrt(np.clip(ed / .45, 0, 1))
    for (dy, dr) in prof: dy = dy * tp; rows.append(np.stack([np.sin(a) * (base + dr - (.06 if np.max(dy) else 0)), y - .42 * np.cos(a) * .55 + dy - wide * (dr > .1) * sm(1.2, 0, np.minimum(a, 2 * np.pi - a)), .12 + np.cos(a) * (base + dr - (.06 if np.max(dy) else 0)) + wide * .3 * (dr > .1) * sm(1.0, 0, np.minimum(a, 2 * np.pi - a))], 1))
    P = C(rows); i = np.arange(len(prof) - 1)[:, None] * n + np.arange(n - 1); T = tris(np.stack([i, i + 1, i + n + 1, i + n], -1).reshape(-1, 4)); nn = normals(P, T); k = len(P); c = np.zeros((2 * k, 4)); c[:, 2] = 1; c[:, 0] = c0
    return Part(C([P, P - nn * thick]), C([nn, -nn]), wt(2 * k, Neck=.45, Spine2=.55), C([T, T[:, ::-1] + k]), mat, c)
def hood(V, top):
    th = np.linspace(0, 2 * np.pi, 41); p = []; r = []
    for t in th: b = .5 - .5 * np.cos(t); p.append([.7 * np.sin(t) * (1 + .3 * b), 5.36 + .62 * b, 1.0 - 1.42 * b]); r.append(.15 + .21 * b ** 1.3)
    q = tube(p, np.array(r), TOP, np.repeat(wt(1, Neck=.25, Spine2=.75), 41, 0), 14); q.P += (near(V, [0, 5.7, .72]) + near(V, [0, 5.7, -.4]) - [0, 11.4, .32]) / 2 + [0, .1, 0]; q.P = q.P + q.N * ((ridge(q.P * 2.2) - .4) * .1 * sm(.9, .1, q.P[:, 2]))[:, None]; return q
def strings(V, top):
    out = []; Q = top.P
    for s in (1, -1):
        y = np.linspace(5.35, 4.25 - .15 * s, 14) + near(V, [0, 5.2, .9])[1] - 5.2; p = []
        for v in y: x = s * (.3 + .03 * np.sin(v * 5)); d = Q[(abs(Q[:, 0] - x) < .15) & (abs(Q[:, 1] - v) < .15)]; p.append([x, v, (d[:, 2].max() if len(d) else 1.2) + .03])
        p = np.array(p); p[1:-1, 2] = (p[:-2, 2] + p[1:-1, 2] * 2 + p[2:, 2]) / 4; out.append(tube(p, .028, INNER, np.repeat(wt(1, Spine2=1), 14, 0), 6))
    return out
def pouch(V, on, x, y, w, h, d, mat=DARK, c0=0, side=0, bev=.18):
    q = near(V, [x, y, 1.0 if not side else .3]); P = on.P; k = 2 if not side else 0; o = 0 if not side else 2; a = [q[0], q[1], q[2]]; s = P[(abs(P[:, 1] - a[1]) < .3) & (abs(P[:, o] - a[o]) < .3) & (np.sign(P[:, k]) == (1 if not side else side))]
    a[k] = np.percentile(abs(s[:, k]), 80) * (side or 1) + (side or 1) * (d if not side else w) * .32; return box(None, a, [w, h, d], mat, 'Spine' if y < 1.5 else 'Spine1' if y < 3 else 'Spine2', 0, bev, c0)
def assemble(parts, floor):
    P = C([p.P for p in parts]); n = C([p.N for p in parts]); W = C([p.W for p in parts]); c = C([p.c for p in parts]); m = C([np.full(len(p.P), p.mat) for p in parts]); o = np.cumsum([0] + [len(p.P) for p in parts]); T = C([p.T + a for p, a in zip(parts, o)])
    i = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, i, 1); w /= np.maximum(w.sum(1, keepdims=True), 1e-9)
    P = (P - [0, floor, 0]) * [-.1, .1, -.1]; n = n * [-1, 1, -1]; return P, n, i, w, c, m, T
def occlude(P, n, T, c, dirs=72, cell=.011):
    """Ambient occlusion from many small shadow maps of the figure itself."""
    Q = C([P, P[T].mean(1), P[T[:, [0, 1]]].mean(1), P[T[:, [1, 2]]].mean(1), P[T[:, [2, 0]]].mean(1)]); k = np.arange(dirs) + .5; y = 1 - 1.45 * k / dirs; r = np.sqrt(np.maximum(0, 1 - y * y)); ph = k * 2.39996; D = np.stack([r * np.cos(ph), y, r * np.sin(ph)], 1); a = np.zeros(len(P)); t = np.zeros(len(P)); S = P + n * .012
    for d in D:
        u = np.cross(d, [0, 1, 0.01]); u /= np.linalg.norm(u); v = np.cross(d, u); g = ((np.stack([Q @ u, Q @ v], 1) + 1.6) / cell).astype(int); z = np.full((300, 300), -9.); ok = (g >= 0).all(1) & (g < 300).all(1); np.maximum.at(z, (g[ok, 0], g[ok, 1]), (Q @ d)[ok]); h = np.clip(((np.stack([S @ u, S @ v], 1) + 1.6) / cell).astype(int), 0, 299); w = np.maximum(0, n @ d); a += w * (z[h[:, 0], h[:, 1]] < S @ d + .014); t += w
    ao = np.clip(a / np.maximum(t, 1e-6), 0, 1); c[:, 2] *= np.where(t > .5, .22 + .78 * ao ** .9, .7)
