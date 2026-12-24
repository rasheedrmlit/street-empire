# Named characters: build, face, clothes and colours. Each is an original person.
import sys; sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from crowd import *
W,B,A,L,M,I=(1,0,0),(0,1,0),(0,0,1),(.55,.12,.33),(.45,.5,.05),(.6,.25,.15)
BK,BR,LB,GR,RD=0x070504,0x1a0e08,0x6a4a26,0x8f8a82,0x5a2414
def p(sex,race,tone,wear,top,hair,hc=BK,**k): return dict(spec=dict(sex='female' if sex=='f' else 'male',race=race,wear=wear,hair=hair,**k),look=[tone,top,0x15171b,hc])
F=dict(
 shadow=p('m',B,.85,'hoodie',0x23262b,'fade',beard=.4), pigeon=p('m',A,.2,'bomber',0x47553a,'short'), whisper=p('f',B,.78,'blazer',0x3a3f48,'curls',age=.15),
 nitro=p('m',B,.72,'leather',0x24140d,'short',beard=.7), abuela=p('f',L,.32,'blazer',0x7b2b34,'bun',GR,age=.75,weight=.5), switchback=p('m',B,.8,'bigtee',0x31506f,'fade',hat='back'),
 laloca=p('f',L,.36,'leather',0x0c0c0d,'long',muscle=.2), brick=p('m',B,.95,'tank',0x6d7276,'bald',muscle=1,weight=.5,beard=.8), viper=p('m',W,.06,'leather',0x0c0c0d,'fade',LB,muscle=.4,beard=.4,age=.2),
 tigre=p('m',L,.42,'tank',0xdedad0,'short',muscle=.9,beard=.7), professor=p('m',A,.18,'shirt',0xb9c3c9,'short',age=.25), patches=p('f',W,.08,'tee',0x54708a,'bob',LB,age=.55),
 smooth=p('m',B,.76,'suit',0xb9ac94,'fade',beard=.5,chain=.025), ghost=p('f',A,.1,'hoodie',0x15171b,'bob'), preacher=p('m',B,.92,'suit',0x111214,'short',GR,age=.6,beard=.8), duchess=p('f',W,.05,'dress',0x1d5b66,'long',LB,age=.2),
 carlos=p('m',L,.3,'suit',0xd8cfc0,'slick',chain=.025,age=.25), destiny=p('f',B,.82,'crop',0xc2922c,'curls'), jerome=p('m',B,.94,'shirt',0x3c4a3a,'short',GR,age=.85,beard=.9), djblaze=p('m',M,.5,'bomber',0x8a2b6a,'curls',shades=1,chain=.035),
 keisha=p('f',B,.74,'blazer',0x30455c,'afro',age=.2), doc=p('m',I,.52,'shirt',0xcfd4d6,'short',GR,age=.45), luna=p('f',A,.12,'hoodie',0x3a2f55,'long'),
 kingpin_kenny=p('m',B,.97,'suit',0x5a1a5e,'fade',chain=.045,shades=1,weight=.4), ice_queen=p('f',W,.02,'blazer',0xd9dde0,'slick' if 0 else 'bob',0x8f7a52), lil_prophet=p('m',B,.86,'hoodie',0x6b1f23,'curls',chain=.03), don_felix=p('m',L,.33,'suit',0x3b3d42,'slick',GR,age=.7,weight=.4,beard=.6), byte=p('m',W,.07,'hoodie',0x23344e,'curls',RD),
 viktor=p('m',W,.05,'suit',0x20242c,'slick',GR,age=.55,muscle=.4,beard=.4),
 ls_plug_1=p('m',L,.4,'shirt',0x8f2f3f,'slick',weight=.7,chain=.05,beard=.6), ls_plug_2=p('m',M,.55,'hoodie',0x15171b,'fade',shades=1), ls_plug_3=p('m',I,.45,'suit',0x3b3d42,'short',age=.3), vc_plug_1=p('m',L,.42,'shirt',0xe2ddd2,'short',GR,age=.8,beard=.7),
 vc_plug_2=p('f',M,.4,'crop',0xd43f8d,'long',0x4a1030), lc_plug_1=p('m',B,.9,'bigtee',0x1a1c20,'fade',hat='cap',beard=.9,muscle=.5), lc_plug_2=p('m',W,.12,'suit',0x23344e,'slick',age=.3), sf_plug_1=p('m',A,.16,'tee',0x5c6b73,'short'), sf_plug_3=p('m',M,.5,'hoodie',0x2c3034,'fade',hat='beanie',shades=1,beard=.9),
 lv_plug_1=p('m',W,.14,'suit',0x7c1f2a,'slick',BR,age=.4,weight=.4), lv_plug_3=p('f',W,.06,'crop',0x2f9d94,'bob',0x9a3a6a), ch_plug_1=p('m',B,.93,'suit',0x2a2f38,'bald',age=.6,beard=.8), ho_plug_1=p('f',L,.38,'tee',0xb0563c,'bun',GR,age=.65,weight=.4), ho_plug_2=p('m',W,.08,'suit',0xe8ebec,'short',BR,age=.35),
 de_plug_1=p('m',W,.15,'bomber',0x4a3b2a,'short',hat='beanie',beard=1,age=.5,weight=.3), at_plug_1=p('f',W,.16,'tee',0x7a4a8a,'long',LB), at_plug_2=p('m',B,.83,'hoodie',0xb7a98a,'afro',chain=.04), ph_plug_1=p('f',B,.7,'tee',0x9fb8c4,'afro',age=.35), dn_plug_1=p('m',W,.2,'shirt',0x4a5a3a,'short',LB,hat='cap',beard=1), px_plug_1=p('m',L,.5,'leather',0x4a3422,'slick',BR,shades=1,age=.4,beard=.8))
F['ls_plug_2']['spec']['hat']='beanie'
FEM={'chin/chin-width-decr':.45,'chin/chin-prominent-decr':.3,'eyes/*-eye-scale-incr':.45,'eyes/*-eye-corner2-up':.3,'mouth/mouth-lowerlip-volume-incr':.45,'mouth/mouth-upperlip-volume-incr':.5,'mouth/mouth-angles-up':.35,'nose/nose-scale-horiz-decr':.5,'nose/nose-scale-vert-decr':.3,'eyebrows/eyebrows-trans-up':.35,'cheek/*-cheek-bones-incr':.4}
MEN={'mouth/mouth-angles-up':.25}
CLO=['tee','hoodie','leather','bomber','shirt','cap','tank']; R=np.random.default_rng(77)
for n in range(14):
    r,t=[(L,(.25,.45)),(B,(.7,.97)),(M,(.45,.65)),(W,(.05,.2)),(L,(.3,.5)),(A,(.12,.3)),(B,(.65,.95))][n%7]; w=CLO[(n*3)%7]; F[f'm{n}']=p('m',r,float(R.uniform(*t)),w if w!='cap' else 'bigtee',int(R.choice([0x555b62,0x15171b,0x47553a,0x6b1f23,0x23344e,0xd9d5ca,0x20365c])),['fade','short','curls','slick','bald','short','afro'][(n*2+n//7)%7],hat='cap' if w=='cap' else None,beard=float(R.choice([0,.4,.7,1])),muscle=float(R.uniform(-.1,.6)),age=float(R.choice([0,0,.2,.35])),chain=.03 if n%4==1 else 0)
for n in range(12):
    r,t=[(L,(.22,.42)),(B,(.65,.95)),(W,(.03,.18)),(M,(.4,.6)),(A,(.1,.25)),(L,(.3,.48))][n%6]; F[f'f{n}']=p('f',r,float(R.uniform(*t)),['tee','crop','blazer','leather','hoodie'][n%5],int(R.choice([0x15171b,0xa92a35,0x2f7d74,0xb0563c,0x54708a,0xe0dcd2,0x4a3f35])),['long','curls','bob','long','curls','afro','long'][n%7],[BK,BK,LB,BK,BK,BR][n%6],age=float(R.choice([0,0,.15,.3])))
if __name__=='__main__':
    keys=sys.argv[3:] or list(F); a,b=int(sys.argv[1]),int(sys.argv[2])
    json.dump({k:v['look'] for k,v in F.items()},open(__import__('os').path.dirname(__import__('os').path.abspath(__file__)) + '/out/por/looks.json','w')) if a==0 else None
    for i,k in enumerate(keys):
        if i%b!=a: continue
        s=dict(F[k]['spec']); s.pop('_',0); s['face']=(FEM if s['sex']!='male' else MEN)|face(1000+list(F).index(k)*7,8 if s['sex']=='male' else 6,1.0 if s['sex']=='male' else .65)
        try: save(f'{__import__("os").path.dirname(__import__("os").path.abspath(__file__))}/out/por/h_{k}.bin',build(s))
        except Exception as e: import traceback; print(k,repr(e)); traceback.print_exc(limit=-3)
    print('done',a)
