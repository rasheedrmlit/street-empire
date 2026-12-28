import sys; sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from cast import *
FACE = [('head/head-square',.6),('head/head-oval',.7),('head/head-round',.5),('head/head-rectangular',.6),('head/head-triangular',.5),('nose/nose-hump-incr',.6),('nose/nose-scale-horiz-incr',.5),('nose/nose-scale-horiz-decr',.5),('nose/nose-scale-vert-incr',.5),('nose/nose-curve-convex',.5),('nose/nose-curve-concave',.5),('nose/nose-point-down',.6),('nose/nose-point-up',.4),('nose/nose-flaring-incr',.6),('mouth/mouth-scale-horiz-incr',.5),('mouth/mouth-lowerlip-volume-incr',.7),('mouth/mouth-upperlip-volume-incr',.7),('mouth/mouth-upperlip-volume-decr',.5),('chin/chin-width-incr',.7),('chin/chin-width-decr',.6),('chin/chin-prominent-incr',.6),('chin/chin-cleft-incr',.7),('chin/chin-height-incr',.5),('cheek/*-cheek-bones-incr',.8),('cheek/*-cheek-volume-incr',.6),('cheek/*-cheek-volume-decr',.7),('eyes/*-eye-scale-decr',.35),('eyes/*-eye-corner1-up',.5),('eyes/*-eye-corner1-down',.4),('eyes/*-eye-bag-incr',.6),('eyes/*-eye-eyefold-down',.5),('eyebrows/eyebrows-trans-down',.5),('eyebrows/eyebrows-angle-down',.6),('forehead/forehead-trans-forward',.4),('forehead/forehead-scale-vert-incr',.4),('neck/neck-scale-horiz-incr',.4)]
FACE = [f for f in FACE if os.path.exists(f"{ROOT}/targets/{f[0].replace('*','l')}.target.gz")]
def face(seed, n=7, amt=1.0):
    r = np.random.default_rng(seed); return {FACE[i][0]: FACE[i][1] * amt * r.uniform(.4, 1.1) for i in r.choice(len(FACE), n, replace=False)}
A, B_, W_, L_, M_ = (0,0,1), (0,1,0), (1,0,0), (.55,.12,.33), (.45,.5,.05)
CROWD = dict(
 tee=dict(wear='tee',race=L_,hair='short',beard=.5,face=face(3)), hoodie=dict(wear='hoodie',race=B_,muscle=.3,hair='fade',beard=.4,chain=.035,face=face(5)), suit=dict(wear='suit',race=W_,age=.4,weight=.3,hair='slick',face=face(8)),
 leather=dict(wear='leather',race=L_,hair='slick',beard=.9,shades=1,face=face(11)), tank=dict(wear='tank',race=M_,muscle=.8,hair='bald',beard=.9,chain=.03,face=face(14)), bomber=dict(wear='bomber',race=A,hair='short',face=face(17)),
 shirt=dict(wear='shirt',race=M_,weight=.35,age=.15,hair='curls',beard=.6,chain=.025,face=face(20)), cap=dict(wear='bigtee',race=B_,weight=.2,hat='cap',beard=.5,face=face(23)), beanie=dict(wear='bomber',race=W_,hat='beanie',beard=1,face=face(26)),
 crop=dict(sex='female',wear='crop',race=L_,hair='long',face=face(31,6,.6)), dress=dict(sex='female',wear='dress',race=B_,hair='bun',face=face(33,6,.6)), active=dict(sex='female',wear='active',race=A,hair='pony',face=face(36,6,.6)), blazer=dict(sex='female',wear='blazer',race=W_,hair='bob',age=.1,face=face(39,6,.6)), ftee=dict(sex='female',wear='tee',race=B_,hair='afro',face=face(42,6,.6)),
 cop=dict(wear='police',race=W_,muscle=.3,hat='cap',face=face(45)), copf=dict(sex='female',wear='police',race=L_,hair='bun',face=face(48,6,.6)), swat=dict(wear='swat',race=W_,muscle=.4,hat='helmet',shades=1,face=face(51)))
if __name__ == '__main__':
    for k in sys.argv[1:]:
        try: r = build(CROWD[k]); save(f'{__import__("os").path.dirname(__import__("os").path.abspath(__file__))}/out/h_{k}.bin', r); print(k, len(r[6]))
        except Exception: import traceback; print(k); traceback.print_exc()
