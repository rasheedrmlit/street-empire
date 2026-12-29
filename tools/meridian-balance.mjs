// Plays like a person: late reactions, limited turn speed, wobbling aim, cover when hurt, retry from the objective after dying.
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { Sim } from '../public/meridian/js/sim.js';
import { bot, seeded } from '../test/meridian-bot.mjs';
// Usage: node tools/meridian-balance.mjs <missions> <difficulties> <casual|average|good> <games each> [endless]
const SKILL={ casual:{react:.55,gain:.075,wob:.026,cap:.05}, average:{react:.38,gain:.11,wob:.016,cap:.07}, good:{react:.26,gain:.17,wob:.009,cap:.1} };
function play({start,op,difficulty,skill,seed,endless}){
  const K=SKILL[skill],rnd=seeded(seed*101+7),log=[]; let step=start||0,total=0,deaths=0; const per={},src={};
  for(let tries=0;tries<30&&total<900;tries++){
    const s=new Sim({op,step,endless,difficulty,rnd}); let dodge=0,seen=0,wx=0,wy=0,wt=0,cover=null,hide=0,hp=100,at=s.mission.index,t0=0,lastT=null;
    while(!s.mission.over&&!s.player.dead&&s.time<(endless?420:400)){
      const p=s.player; let i=bot(s); const q=s.mission.step;
      if(i.aim){ seen+=1/60; if(seen<K.react){i.fire=false;i.turn=i.look=0} else { if((wt-=1/60)<=0){wt=.22;wx=(rnd()+rnd()-1)*K.wob;wy=(rnd()+rnd()-1)*K.wob*.7} const c=(v,m)=>Math.max(-m,Math.min(m,v)); const off=Math.abs(i.turn); i.turn=c(i.turn*K.gain*1.6+wx*.25,K.cap); i.look=c(i.look*K.gain*1.6+wy*.25,K.cap); if(off<.06)i.fire=s.time%.55<.3; } } else { seen=Math.max(0,seen-1/30); i.turn=Math.max(-K.cap,Math.min(K.cap,i.turn||0)); }
      if(i.aim&&!s.vehicles.some(v=>!v.dead)){ let near=1e9; for(const f of s.foes('us')){const d=Math.hypot(f.pos.x-p.pos.x,f.pos.z-p.pos.z); if(d<near&&s.clear(p.eye,f.eye))near=d;} if(near>60&&near<1e8&&!endless&&s.time%6>2)i.fire=false; }
      // low on ammunition: walk to the nearest box and refill
      const g0=p.arms.guns[0]; if(g0.reserve<30&&!q.limit&&(!i.aim||g0.loaded+g0.reserve===0)){ const b=s.boxes.filter(b=>b.ammo).sort((a,b)=>Math.hypot(a.x-p.pos.x,a.z-p.pos.z)-Math.hypot(b.x-p.pos.x,b.z-p.pos.z))[0]; if(b){ if(s.usable()==='ammo')i={turn:0,look:0,use:true}; else { const c=s.nav.center(s.nav.open(b.x,b.z)),path=s.nav.path(p.pos.x,p.pos.z,c.x,c.z),w=path[Math.min(1,path.length-1)]||c,a=Math.atan2(w.z-p.pos.z,w.x-p.pos.x)-p.yaw; i={...i,y:Math.cos(a),x:Math.sin(a),use:false}; } } }
      // hurt: break contact
      if((p.vitals.hp<48||p.arms.spec.recoilless&&p.arms.reloading>1&&s.vehicles.some(v=>!v.dead))&&hide<=0){hide=5;cover=null} if(hide>0){ hide-=1/60; if(p.vitals.hp>92&&!(p.arms.spec.recoilless&&p.arms.reloading))hide=0; const foes=[...s.vehicles.filter(v=>!v.dead),...s.foes('us')].filter(f=>s.clear(p.eye,f.eye)&&!f.drone); const f=foes[0]; if(f&&!cover)cover=s.nav.cover(p.pos.x,p.pos.z,f.eye,12,[]); if(cover){ const path=s.nav.path(p.pos.x,p.pos.z,cover.x,cover.z),w=path[Math.min(1,path.length-1)]||cover; const a=Math.atan2(w.z-p.pos.z,w.x-p.pos.x)-p.yaw,d=Math.hypot(cover.x-p.pos.x,cover.z-p.pos.z); if(d>.7){i={...i,y:Math.cos(a),x:Math.sin(a),fire:i.fire&&seen>K.react}} else i={...i,x:0,y:0,crouch:!p.crouched,fire:false}; } } else if(p.crouched)i.crouch=true;
      if(dodge>0){dodge-=1/60; if(dodge<2.2)i.x=i.x||(seed%2?1:-1)}
      s.step(1/60,i); const ev=s.drain(), h=p.vitals.hp; if(ev.some(e=>e.type==='lock'))dodge=2.2+K.react*0+.0001+.3; if(h<hp-.01){ const loss=hp-h, hu=ev.find(e=>e.type==='hurt'), boom=ev.some(e=>e.type==='explode'); let who='?'; if(boom)who='blast'; else if(hu){let b=null,bd=3;for(const o of [...s.soldiers.filter(o=>o.team==='kar'),...s.vehicles]){const d=Math.hypot(o.pos.x-hu.from.x,o.pos.z-hu.from.z);if(d<bd){bd=d;b=o}}who=b?(b.weapon||'btr'):'?'} src[who]=(src[who]||0)+loss; } hp=h;
      if(s.mission.index!==at||s.mission.over){ const id=s.op.steps[at]?.id||'endless'; (per[id]||={n:0,t:0}).t+=s.time-t0; t0=s.time; at=s.mission.index; }
    }
    total+=s.time; if(endless)return {op,difficulty,skill,seed,wave:s.mission.wave,t:Math.round(s.time),src};
    if(process.env.DBG&&s.time>=400)console.log('STALL',op,difficulty,seed,s.mission.step.id,JSON.stringify(s.player.pos),'hp',s.player.vitals.hp|0,'ammo',s.player.arms.gun.loaded,s.player.arms.gun.reserve,s.player.arms.index,'foes',JSON.stringify(s.foes('us').map(f=>[f.weapon,f.pos.x|0,f.pos.z|0,s.clear(s.player.eye,f.eye)])),hide,cover); if(s.mission.state==='won')return {op,difficulty,skill,seed,won:true,deaths,total:Math.round(total),per,src};
    deaths++; const id=s.mission.step.id; (per[id]||={n:0,t:0}).n++; if(s.time>=400)per[id].stall=1; step=s.mission.index;
  } return {op,difficulty,skill,seed,won:false,deaths,total:Math.round(total),per,src};
}
if(isMainThread){
  const [,,ops,diffs,skills,seeds,endless]=process.argv, jobs=[]; for(const op of ops.split(','))for(const difficulty of diffs.split(','))for(const skill of skills.split(','))for(let seed=1;seed<=+seeds;seed++)jobs.push({op,difficulty,skill,seed,endless:!!endless});
  const out=[],t=Date.now(); await Promise.all([0,1,2,3].map(async()=>{while(jobs.length){const j=jobs.shift();await new Promise(r=>{const w=new Worker(new URL(import.meta.url),{workerData:{person:j}});w.once('message',m=>{out.push(m);r()});w.once('error',e=>{console.log(e.stack.slice(0,300));r()})})}}));
  const g={}; for(const o of out)(g[[o.op,o.difficulty,o.skill].join(' ')]||=[]).push(o);
  for(const k of Object.keys(g).sort()){ const a=g[k],n=a.length,sum={},src={}; for(const o of a){for(const [i,v] of Object.entries(o.per||{})){const q=sum[i]||={n:0,t:0,s:0};q.n+=v.n;q.t+=v.t;q.s+=v.stall||0} for(const [i,v] of Object.entries(o.src))src[i]=(src[i]||0)+v/n}
    console.log(k.padEnd(24),endless?`waves ${a.map(o=>o.wave).sort((x,y)=>x-y)} t ${a.map(o=>o.t)}`:`won ${a.filter(o=>o.won).length}/${n} deaths ${(a.reduce((x,o)=>x+o.deaths,0)/n).toFixed(1)} [${a.map(o=>o.deaths)}] time ${Math.round(a.reduce((x,o)=>x+o.total,0)/n)}s |`,Object.entries(sum).map(([i,v])=>`${i} ${(v.n/n).toFixed(1)}x ${Math.round(v.t/n)}s${v.s?' STALL'+v.s:''}`).join(', '),'| dmg',Object.entries(src).sort((x,y)=>y[1]-x[1]).map(([i,v])=>i+' '+Math.round(v)).join(' ')); }
  console.log('took',Math.round((Date.now()-t)/1000)+'s');
} else if(workerData?.person) parentPort.postMessage(play(workerData.person));
