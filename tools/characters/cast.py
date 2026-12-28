from ppl import *
COTTON, DENIM, LEATHER, WOOL, NYLON, RIB, CAMO = range(7)
def ty(p, t):
    for q in (p if isinstance(p, list) else [p]): q.c[:, 3] = t / 255
    return p
def body_top(V): return Part(take(V, ['helper-tights']).P, None, None, None, 0)
def tee(V, slv=.62, ease=.13, bottom=-.55, mat=TOP, neck=crew(), hang=.75, t=COTTON, **k): return ty(garment(V, [sleeve(slv), above(bottom), neck, nocrotch], mat, ease, 3, hang, **k), t)
def jeans(V, width=1.0, ease=.1, t=DENIM, bottom=-7.62, mat=BOT, top=.95, **k): return ty(garment(V, [below(top), lambda B, W, A: B[:, 1] - bottom, lambda B, W, A: .2 - A], mat, ease, 4, 0, width, **k), t)
under = lambda y: (lambda B, W, A: C([[1]]) if 0 else B[:, 1] - y)
def bare(*fields): # skin shown where any field is positive
    return lambda B, W, A: np.max([f(B, W, A) for f in fields], 0)
head = lambda B, W, A: B[:, 1] - 5.35 - .5 * sm(.2, -.2, B[:, 2]) - np.maximum(0, abs(B[:, 0]) - .8) * 1.2
arms = lambda t: lambda B, W, A: A - t
legs_ = lambda y: lambda B, W, A: np.minimum(y - B[:, 1], B[:, 1] + 7.95)
chest = lambda y: lambda B, W, A: np.minimum(B[:, 1] - y, .8 - abs(B[:, 0])) * (B[:, 2] > .2) - .01
def belt(V, src_ease=.2, t=LEATHER): return ty(garment(V, [below(.98), above(.66), lambda B, W, A: .2 - A], DARK, src_ease, 4, 0, 0, 0), t)

def outfit(V, kind, sex):
    """Returns the clothing parts, the skin that stays visible, and the shoe type."""
    f = sex == 'female'
    if kind == 'tee': return [tee(V), jeans(V)], bare(head, arms(.5)), 'sneaker'
    if kind == 'bigtee': return [tee(V, .92, .2, -.75, hang=1), jeans(V, 1.2, .14)], bare(head, arms(.8)), 'sneaker'
    if kind == 'hoodie':
        cuffs = ty(garment(V, [lambda B, W, A: A - 1.8, sleeve(1.96)], TOP, .12, 3, 0, 0, .1), RIB); band = ty(garment(V, [above(-.68), below(-.36), lambda B, W, A: .2 - A], TOP, .17, 4, .9, 0, .1), RIB)
        t = tee(V, 1.88, .24, -.42, hang=.95, neck=crew(.12), fold=1.7); pocket = ty(garment(V, [above(-.35), below(1.1), lambda B, W, A: (.98 - .32 * sm(.2, 1.0, B[:, 1])) - abs(B[:, 0]), lambda B, W, A: B[:, 2] - .3], TOP, .27, 3, .95, 0, .5), COTTON); return [t, cuffs, band, pocket, ty(hood(V, t), COTTON), *strings(V, t), jeans(V, .98, .17, NYLON, -7.5)], bare(head, arms(1.8)), 'sneaker'
    if kind == 'tank': return [ty(garment(V, [tank, above(-.6), lambda B, W, A: np.where(B[:, 2] > .2, 5.0 + .9 * np.maximum(0, abs(B[:, 0]) - .3) - B[:, 1] + 0, 5.55 + .4 * np.maximum(0, abs(B[:, 0]) - .3) - B[:, 1])], TOP, .08, 2, .5), RIB), jeans(V, 1.35, .2, COTTON, -4.6), belt(V, .22)], bare(lambda B, W, A: B[:, 1] - 3.6, arms(0), legs_(-4.2)), 'sneaker'
    if kind == 'bomber':
        j = garment(V, [sleeve(1.86), above(-.1), opening(-3, .18, .5, 0), crew(.12)], TOP, .27, 4, .9, 0, 1.6); b = ty(garment(V, [above(-.42), below(-.08), opening(-3, .18, .5, 0), lambda B, W, A: .2 - A], TOP, .22, 4, .9, 0, .1), RIB); cu = ty(garment(V, [lambda B, W, A: A - 1.8, sleeve(1.97)], TOP, .13, 3, 0, 0, .1), RIB)
        return [ty(j, NYLON), b, cu, ty(collar(V, body_top(V).P, .3, 0, TOP, 5.82, .7), RIB), tee(V, .1, .1, -.35, INNER, hang=.6), jeans(V, .92)], bare(head, arms(1.8)), 'sneaker'
    if kind == 'leather':
        j = garment(V, [sleeve(1.9), above(-.35), opening(-3, .16, .75, 0), crew(.12)], TOP, .2, 3, .7, 0, 1.3); l = garment(V, [below(5.3), above(3.0), opening(-3, .16, .75, 0), lambda B, W, A: np.where(B[:, 2] > .3, .36 + .2 * sm(3, 4.6, B[:, 1]) - abs(abs(B[:, 0]) - .16 - .59 * np.clip((B[:, 1] + 3) / 8.5, 0, 1) ** .8 - .02), -1)], TOP, .27, 3, .7, 0, 0)
        return [ty(j, LEATHER), ty(l, LEATHER), ty(collar(V, body_top(V).P, .3, .22, TOP, 5.8, .8), LEATHER), tee(V, .1, .09, -.3, INNER, hang=.5), jeans(V, .86)], bare(head, arms(1.8)), 'boot'
    if kind in ('suit', 'blazer'):
        o = opening(1.6 if not f else 1.9, .03, .72, .5); w = lambda B: .03 + .69 * np.clip((B[:, 1] - 1.6) / 3.9, 0, 1) ** .8
        j = garment(V, [sleeve(1.88), above(-1.25), o, crew(.1), nocrotch], TOP, .2, 5, .7, 0, .8); l = garment(V, [below(5.35), above(1.6), o, lambda B, W, A: np.where(B[:, 2] > .3, .02 + .4 * sm(1.6, 4.3, B[:, 1]) * (1 - .35 * (B[:, 1] > 4.35)) - (abs(B[:, 0]) - w(B)), -1)], TOP, .255, 5, .7, 0, 0)
        sh = garment(V, [sleeve(1.95), above(.5), vneck(4.55, .42) if kind == 'suit' else vneck(3.9, .5)], INNER, .085, 3, .3, 0, .5); pk = garment(V, [below(4.02), above(3.82), lambda B, W, A: .26 - abs(B[:, 0] - .95), lambda B, W, A: B[:, 2]], TOP, .225, 5, .7, 0, 0)
        return [ty(j, WOOL), ty(l, WOOL), ty(pk, WOOL), ty(collar(V, body_top(V).P, .24, .2, TOP, 5.76, 1.0), WOOL), sh, collar(V, body_top(V).P, .34, .16, INNER, 5.8, .32, wide=.16), jeans(V, 1.0, .13, WOOL, -7.75), belt(V, .15)], bare(head, chest(3.6), arms(1.85)), 'dress'
    if kind == 'shirt':  # open-collar short-sleeve resort shirt
        o = opening(3.3, .01, .5, 0); s = garment(V, [sleeve(.78), above(-.95), o, crew(.05), nocrotch], TOP, .17, 3, 1, 0, 1.2); pl = garment(V, [above(-.6), below(3.4), lambda B, W, A: .11 - abs(B[:, 0]), lambda B, W, A: B[:, 2] - .2], TOP, .19, 3, 1, 0, 1.2); return [s, pl, collar(V, body_top(V).P, .26, .3, TOP, 5.78, .5, wide=.42), jeans(V, 1.0, .12, COTTON)], bare(head, chest(3.0), arms(.6)), 'dress'
    if kind == 'crop': return [ty(garment(V, [strap, above(2.35)], TOP, .05, 1, 0, 0, .4), RIB), jeans(V, .95, .08, top=1.75), ], bare(lambda B, W, A: np.where(A > .1, 1, B[:, 1] - 1.45)), 'sneaker'
    if kind == 'dress':
        t = garment(V, [strap, above(.2)], TOP, .05, 1, 0, 0, .5); s = garment(V, [below(.5), above(-3.5)], TOP, .05, 2, 0, 0, 0, 1, ('helper-skirt',), extra=lambda m, A: slim(m, .5)); return [t, s], bare(lambda B, W, A: np.where(A > .1, 1, B[:, 1] - 3.2), legs_(-3.25)), 'dress'
    if kind == 'active': return [ty(garment(V, [strap, above(2.7)], TOP, .05, 1, 0, 0, .2), NYLON), ty(jeans(V, .3, .035, NYLON, -7.0, top=1.7, fold=.35), NYLON)], bare(lambda B, W, A: np.where(A > .1, 1, B[:, 1] - 1.4), legs_(-6.8)), 'sneaker'
    if kind in ('police', 'swat'):
        s = tee(V, .8 if kind == 'police' else 1.92, .13, -.3, neck=crew(.05), hang=.3); v = garment(V, [above(.95), below(5.35), lambda B, W, A: 1.32 + .18 * sm(4.4, 3.4, B[:, 1]) - abs(B[:, 0]), lambda B, W, A: np.where(B[:, 1] > 4.75, .52 * 0 + abs(B[:, 0]) - .5 - .0 * B[:, 1], 1.), lambda B, W, A: .55 - A], GEAR, .34, 8, .9, 0, .15, hem=.2)
        p = [s, ty(v, NYLON), jeans(V, .98, .15, COTTON, -7.4), ty(garment(V, [below(1.0), above(.55), lambda B, W, A: .2 - A], DARK, .3, 6, 0, 0, 0, hem=.12), LEATHER), collar(V, body_top(V).P, .28, .2, TOP, 5.8, .3)]
        bl = p[3]
        for sd, w, h, d in ((-1, .32, .8, .5), (1, .28, .5, .45)): p.append(ty(pouch(V, bl, sd * 1.5, .62, w, h, d, side=sd), NYLON))
        for x, w, h in ((1.0, .45, .4), (-.95, .34, .42)): p.append(ty(pouch(V, bl, x, .75, w, h, .22), NYLON))
        if kind == 'police': p += [pouch(V, v, .72, 4.1, .3, .38, .07, METAL, 1), ty(pouch(V, v, -.8, 4.0, .28, .6, .2), NYLON), ty(pouch(V, v, -.35, 2.4, .5, .55, .2), NYLON)]
        else: p += [ty(pouch(V, v, x, 2.2, .5, .75, .28), NYLON) for x in (-.6, 0, .6)] + [ty(pouch(V, v, -.8, 4.0, .36, .7, .22), NYLON)] + [ty(box(None, J_[b] + [0, 0, .62], [.85, 1.05, .28], DARK, b), NYLON) for J_ in [{q: joints(V)[BI[q]] for q in ('LeftLeg', 'RightLeg')}] for b in ('LeftLeg', 'RightLeg')]
        return p, bare(head, arms(.7 if kind == 'police' else 1.85)), 'boot'
def slim(m, k): y = sm(.6, -3.4, m.B[:, 1]); m.P[:, 0] *= 1 - .22 * y * k * 2; m.P[:, 2] = .25 + (m.P[:, 2] - .25) * (1 - .22 * y * k * 2)

def build(spec, fine=True):
    V = person(spec.get('sex', 'male'), spec.get('race', (1, 0, 0)), spec.get('age', 0), spec.get('muscle', 0), spec.get('weight', 0), spec.get('height', 0), spec.get('face'))
    parts, show, shoe = outfit(V, spec['wear'], spec.get('sex')); S_, floor = shoes(V, shoe); hs = spec.get('hair', 'short'); hat = spec.get('hat')
    parts += [S_, skin(V, show, 1.0 if hs not in ('bald',) else 0, spec.get('beard', 0), fine, .62 if spec.get('sex') == 'female' else 1.)] + eyes(V)
    if hat == 'cap': parts += cap(V) ; hs = hs if hs in ('long',) else None
    elif hat == 'back': parts += cap(V, True); hs = None
    elif hat == 'beanie': parts += beanie(V); hs = None
    elif hat == 'helmet': parts += helmet(V); hs = None
    if hs: parts += hair(V, hs)
    if spec.get('shades'): parts += shades(V)
    if spec.get('chain'): parts.append(chain(V, parts[0] if spec['wear'] not in ('suit', 'shirt', 'leather', 'bomber', 'crop', 'dress') else body_top(V), spec['chain']))
    P, n, i, w, c, m, T = assemble(parts, floor); occlude(P, n, T, c); J = (joints(V) - [0, floor, 0]) * [-.1, .1, -.1]; return P, n, i, w, np.clip(c, 0, 1), m, T, J
def save(path, r):
    P, n, i, w, c, m, T, J = r; q = np.round(w * 255).astype(int); q[:, 0] += 255 - q.sum(1)
    hd = json.dumps({'n': len(P), 't': len(T), 'joints': J.round(4).tolist()}).encode(); hd += b' ' * (-len(hd) % 4)
    with open(path, 'wb') as f:
        f.write(np.uint32(len(hd)).tobytes()); f.write(hd); f.write(C([np.round(P * 15000), m[:, None]], 1).astype('<i2').tobytes()); f.write(C([np.round(n * 127), 0 * m[:, None]], 1).astype('i1').tobytes()); f.write(i.astype('u1').tobytes()); f.write(q.astype('u1').tobytes()); f.write(np.round(c * 255).astype('u1').tobytes()); f.write(T.astype('<u4').tobytes())
