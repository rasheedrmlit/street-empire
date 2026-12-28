import * as THREE from 'three';
import { Sim } from './sim.js';
import { OPS } from './ops.js';
import { clearLine } from './layout.js';
import { DIFFICULTY } from './weapons.js';
import { ACTIONS, keyName, last, records, resetSettings, save, settings } from './settings.js';
import { World, helicopter } from './view/world.js';
import { Effects } from './view/effects.js';
import { Hands } from './view/hands.js';
import { Post } from './view/post.js';
import { SoldierView, loadBody } from './view/soldiers.js';
import { Sound } from './audio.js';
import { Input } from './input.js';
import { Hud } from './hud.js';

const $ = (id) => document.getElementById(id), canvas = $('view'), el = (tag, text, props) => Object.assign(document.createElement(tag), { textContent: text }, props);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.autoClear = false; renderer.info.autoReset = false;
const camera = new THREE.PerspectiveCamera(72, 1, .05, 5000), post = new Post(renderer), sound = new Sound(), hud = new Hud(), V = new THREE.Vector3(), M4 = new THREE.Matrix4(), EU = new THREE.Euler(), TOP = Math.min(devicePixelRatio || 1, 1.75);
let state = 'loading', kit, G = null, shake = 0, dip = 0, clock = 0; const speed = { ratio: TOP, tier: 'high', slow: 0, fast: 0, ms: 14 };
const input = new Input(canvas, { onPause: () => pause(), onUnlock: () => { $('nolock').hidden = false; setTimeout(() => { $('nolock').hidden = true; }, 6000); } });

function size() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(speed.ratio); renderer.setSize(w, h, false); post.size(w * speed.ratio, h * speed.ratio, speed.tier); camera.aspect = w / h; camera.updateProjectionMatrix(); }
function quality() { const q = settings.quality; speed.tier = q === 'auto' ? (input.touch ? 'medium' : 'high') : q; speed.ratio = q === 'low' ? Math.min(TOP, 1) : TOP; speed.slow = speed.fast = 0; speed.ms = 14; size(); }
addEventListener('resize', size);

/** Build a fresh game. The menu uses one too, so the place you are about to fight in is behind the title. */
function create(o) {
  if (G) { G.scene.traverse((q) => { q.geometry?.dispose?.(); q.shadow?.map?.dispose(); }); G.views.forEach((v) => v.dispose()); G.scene.environment?.dispose(); } hud.reset(); document.body.classList.toggle('night', OPS[o.op || 'port'].sky === 'night'); document.body.classList.toggle('bright', OPS[o.op || 'port'].sky === 'dawn');
  const sim = new Sim({ difficulty: last.difficulty, ...o }), scene = new THREE.Scene(), world = new World(renderer, scene, sim), fx = new Effects(scene, world.night), hands = new Hands(kit, world);
  G = { sim, scene, world, fx, hands, views: new Map(), heli: null, muzzle: new THREE.Vector3(), eject: new THREE.Vector3(), nvg: false, nv: 0, gain: 5, fade: 0, o }; renderer.toneMappingExposure = world.night ? 1.25 : world.env.snow ? .66 : .74; for (const [x, y, z, rate, big] of sim.op.view.fires || []) fx.column({ x, y, z }, [.15, .14, .135], rate, big);
  const g = new THREE.SphereGeometry(.034, 12, 10).scale(1, 1.12, 1); G.fragMesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0x39422c, roughness: .6 }), 6); G.fragMesh.count = 0; G.fragMesh.frustumCulled = false; scene.add(G.fragMesh); ride(); if (location.hash === '#debug') window.__game = { sim, G, input, renderer, camera, post, speed, play, create, state: () => state };
}
const PANELS = ['menu', 'paused', 'over', 'options', 'credits'];
function show(id) { for (const k of PANELS) $(k).hidden = k !== id; document.body.classList.toggle('playing', !id); if (id && input.pad) $(id).querySelector('button')?.focus(); }
function play(o = {}) {
  o = { op: last.op, endless: last.mode === 'endless', step: 0, ...o }; sound.start(); create(o); sound.weather(G.world.night); sound.snow = !!G.world.env.snow; state = 'play'; show(null); input.reset(); input.active = true; input.lock(); G.full = !o.step;
  if (o.endless) hud.say('Anvil', 'Relief is hours out. Dig in and make them pay for every metre.'); else if (!o.step) hud.say(...G.sim.op.hello); else if (G.sim.mission.step.say) hud.say(...G.sim.mission.step.say);
  if (G.world.night) hud.tip('{nvg} turns night vision on and off'); if (!records.tips) { hud.tip('{order} sends your squad where you are looking. Press it again to call them back', '{melee} uses the knife. {frag} throws a grenade', 'Hold {use} at a green ammo box to resupply'); records.tips = 1; save(); }
}
function pause() { if (state !== 'play') return; state = 'paused'; input.release(); show('paused'); sound.rotor(0); sound.engine(0); $('resume').focus(); }
function resume() { state = 'play'; show(null); input.reset(); input.active = true; input.lock(); }
function finish() {
  const { sim } = G, op = sim.op, m = sim.mission, won = m.state === 'won', s = sim.stats, t = Math.round(sim.time), mm = (n) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`; state = 'over'; input.release(); sound.rotor(0); sound.engine(0); sound.sting(won || sim.endless && m.wave > 5);
  const key = `${op.id}.${sim.endless ? 'endless' : 'mission'}.${last.difficulty}`, was = records[key] || {}, counts = G.full && (won || sim.endless), better = counts && sim.score > (was.score || 0); if (counts) { records[key] = { score: Math.max(was.score || 0, sim.score), time: won ? Math.min(was.time || 1e9, t) : 0, wave: Math.max(was.wave || 0, m.wave) }; save(); }
  $('over-title').textContent = sim.endless ? `Held to wave ${m.wave}` : won ? 'Mission complete' : sim.player.dead ? 'Killed in action' : 'Mission failed'; $('over-text').textContent = won ? op.debrief : sim.endless ? 'They got through in the end. They paid for it.' : m.step.lost;
  const rows = [['Score', sim.score.toLocaleString()], ['Kills', s.kills], ['Head shots', s.heads], ['Accuracy', (s.shots ? Math.round(100 * Math.min(s.hits, s.shots) / s.shots) : 0) + '%'], ['Time', mm(t)]]; if (records[key]) rows.push(['Best score', records[key].score.toLocaleString() + (better && was.score ? ' (new)' : '')]); if (won && records[key]?.time) rows.push(['Best time', mm(records[key].time)]); $('stats').replaceChildren(...rows.flatMap(([a, b]) => [el('dt', a), el('dd', b)]));
  const retry = !won && !sim.endless && m.index > 0, ids = Object.keys(OPS), next = won && ids[ids.indexOf(op.id) + 1]; $('retry').hidden = !retry; $('next').hidden = !next; if (next) { $('next').textContent = `Next: ${OPS[next].name}`; $('next').onclick = () => { last.op = next; save(); play(); }; } $('again').textContent = won || sim.endless ? 'Play again' : 'Restart mission'; G.retry = m.index; show('over'); (next ? $('next') : retry ? $('retry') : $('again')).focus();
}

function events(list) {
  const { sim, fx } = G, p = sim.player, kick = settings.shake ? 1 : 0; for (const e of list) switch (e.type) {
    case 'shot': { const v = G.views.get(e.shooter), id = e.weapon.id || e.shooter.arms.gun.id, tank = G.world.vehicles.get(e.shooter), soft = e.weapon.quiet ? .3 : 1; if (e.weapon.recoilless) { const y = p.yaw; for (let i = 0; i < 34; i++) fx.smoke.add({ x: G.muzzle.x - Math.cos(y) * 1.3, y: G.muzzle.y, z: G.muzzle.z - Math.sin(y) * 1.3 }, { x: -Math.cos(y) * (4 + Math.random() * 15) + (Math.random() - .5) * 5, y: (Math.random() - .3) * 3, z: -Math.sin(y) * (4 + Math.random() * 15) + (Math.random() - .5) * 5 }, .2, 1.7, 1 + Math.random(), [.62, .6, .57], .4, 3.5, .3); shake = Math.min(1.6, shake + kick); } if (tank) { const c = id === 'cannon'; if (c) tank.kick = 1; fx.muzzle(tank.muzzle, e.d, c ? 2.6 : 1); sound.shot(id, e.p); } else if (e.mine) { fx.muzzle(G.muzzle, e.d, (e.weapon.kg > 6 ? 1.2 : 1) * soft, true); if (soft === 1) G.hands.flash.intensity = 1.6; if (!e.weapon.recoilless) fx.shell(G.eject, { x: -Math.sin(p.yaw), z: Math.cos(p.yaw) }); G.hands.kick = Math.min(1.4, G.hands.kick + .8); shake = Math.min(1, shake + (e.weapon.scope ? .3 : .11) * kick); input.rumble(e.weapon.scope ? .7 : .3, 50); sound.shot(id, null, true); } else { if (v) fx.muzzle(v.muzzle, e.d, soft); sound.shot(id, e.p); } break; }
    case 'impact': fx.impact(e); if (!e.exit) sound.impact(e); break; case 'flesh': if (!e.you) fx.flesh(e.p, e.d); break; case 'whiz': sound.whiz(e.p, e.q); shake = Math.min(1, shake + .08 * kick); break;
    case 'trail': (fx.ended ||= []).push(e.b); break; case 'mark': hud.mark(e.kill, e.head); sound.mark(e.kill); break; case 'points': hud.feed(e.why, e.n); break;
    case 'hurt': hud.hurt(p, e.from); sound.hurt(); shake = Math.min(1.4, shake + .3 * kick); input.rumble(.8, 120); break; case 'explode': { fx.explode(e.p, e.big); sound.explode(e.p); const d = Math.hypot(e.p.x - p.pos.x, e.p.z - p.pos.z); shake = Math.min(2.5, shake + (e.big ? 50 : 16) / (4 + d) * kick); input.rumble(Math.min(1, 12 / (4 + d)), 300); break; }
    case 'step': sound.step(e.run, e.quiet); break; case 'land': dip = Math.min(.16, e.v * .02); sound.step(true); break; case 'slide': sound.play(sound.noise, { gain: .25, cut: 900, len: .6 }); break; case 'reload': sound.reload(p.arms.gun.id, e.mine, e.p); break; case 'empty': sound.tick(.25, 3000); break; case 'swap': sound.tick(.18, 1500, .1, .06); break; case 'throw': sound.tick(.2, 1200, 0, .1, e.p); if (!e.p) G.hands.toss = 1; break; case 'clink': sound.ping(2300, .12, .06, e.p); break;
    case 'melee': sound.slash(e.hit); break; case 'resupply': sound.supply(); hud.feed('Resupplied'); break; case 'dark': G.world.dark(); sound.power(); if (!G.nvg) hud.tip('{nvg} turns night vision on and off'); break; case 'order': sound.radio(); break;
    case 'say': hud.say(e.who, e.text); break; case 'phase': if (sim.mission.over && !p.dead) G.endAt = e.phase === 'won' ? (sim.op.finale ? 4.5 : 2.6) : 2.6; if (e.phase === 'armor') hud.tip('Press {3} for the AT4. Bullets will not stop a BTR', 'It takes three rockets. Reload behind cover, and keep moving'); break; case 'lock': sound.lock(e.p); if (!G.warned) { G.warned = true; hud.say('Reyes', 'Cannon is swinging round on you. Move!'); } break; case 'freed': sound.slash(true); break; case 'died': G.endAt = 2.4; input.fire = false; break;
  }
}
/** Send the helicopter when the step calls for one, timed so it lands as a hold ends. */
function ride() { const m = G.sim.mission, q = m.step; if (!G.heli && q.ride && (q.kind !== 'hold' || m.left < 16)) callRide(); }
function callRide() { const X = G.sim.op.steps.at(-1).at; G.heli = helicopter(G.world.mats.paint); G.heli.t = 0; G.scene.add(G.heli); G.fx.column({ x: X.x + 5.5, y: .1, z: X.z + 4 }, [.16, .42, .16], 9, .5); }
function heli(dt) {
  const h = G.heli; if (!h) return; const X = G.sim.op.steps.at(-1).at; h.t += dt; const k = Math.min(1, h.t / 15), e = 1 - (1 - k) ** 3, up = G.sim.mission.phase === 'won' ? Math.max(0, h.t - (h.off ||= h.t)) : 0; h.position.set(X.x + 9 * e + (1 - e) * 110, (1 - e) * 42 + .15 + up * up * 1.5 + Math.sin(h.t * 1.3) * .08 * (1 - e + .1), X.z - 6 * e - (1 - e) * 190); h.rotation.set((1 - e) * .16, -.5 + (1 - e) * 2.2, 0); h.rotor.rotation.y += dt * 29; h.tail.rotation.x += dt * 44; const d = Math.hypot(h.position.x - G.sim.player.pos.x, h.position.z - G.sim.player.pos.z); sound.rotor(state === 'play' ? Math.min(.55, 9 / (d + 8)) : 0);
  if (k > .8 && Math.random() < dt * 22) { const a = Math.random() * 6.3; G.fx.smoke.add({ x: h.position.x + Math.cos(a) * 5, y: .2, z: h.position.z + Math.sin(a) * 5 }, { x: Math.cos(a) * 7, y: .6, z: Math.sin(a) * 7 }, .4, 2, 1, [.6, .53, .44], .2, 1.4, .2); }
}
/** World point to screen pixels, or null when it is off screen. */
function project(p) { V.set(p.x, p.y, p.z).project(camera); if (V.z > 1) return null; const x = (V.x * .5 + .5) * innerWidth, y = (-V.y * .5 + .5) * innerHeight; return x < 24 || x > innerWidth - 24 || y < 60 || y > innerHeight - 40 ? null : { x, y }; }
/** How tense the music should be. */
function mood() { const { sim } = G; if (state !== 'play') return .12; if (sim.mission.over) return .2; let v = .22; for (const s of sim.soldiers) if (s.team === 'kar' && !s.dead && s.alert) v = Math.max(v, s.far() < 60 ? (s.sees ? 1 : .7) : .5); return sim.mission.step.limit || sim.vehicles.some((q) => !q.dead) ? Math.max(v, .85) : v; }

function draw(dt) {
  const { sim, scene, world, fx, hands } = G, p = sim.player, menu = state === 'menu', op = sim.op; if (state === 'play') ride(); world.update(dt, sim); const tank = sim.vehicles.find((q) => !q.dead); sound.engine(tank && state === 'play' ? Math.min(.4, 5 / (Math.hypot(tank.pos.x - p.pos.x, tank.pos.z - p.pos.z) + 6)) : 0, .8 + Math.abs(tank?.vel.x || 0) * .11); for (const q of sim.vehicles) if (q.dead && !q.burning) { q.burning = true; fx.column({ x: q.pos.x, y: 2.2, z: q.pos.z }, [.1, .095, .09], 6, 1); } if (world.thunder) { world.thunder = false; sound.thunder(); } clock += dt;
  for (const s of [...sim.soldiers]) { let v = G.views.get(s); if (!v) { v = new SoldierView(kit, scene, s, G.count = (G.count || 0) + 1); G.views.set(s, v); } if (s.dead && s.deadFor > 25) { v.dispose(); G.views.delete(s); sim.soldiers.splice(sim.soldiers.indexOf(s), 1); continue; } v.update(dt, menu ? { x: 35, z: 0 } : p.pos); }
  if (menu) { const t = clock * .09, up = innerWidth < innerHeight; camera.fov = up ? 62 : 44; const { from: a, to: b } = op.view; camera.position.set(a[0] + Math.sin(t) * 1.2, a[1], a[2] + Math.sin(t * .7) * .5); camera.lookAt(b[0], b[1], b[2] + Math.sin(t)); world.follow({ x: a[0], z: a[2] }, Math.atan2(b[2] - a[2], b[0] - a[0])); }
  else {
    const e = p.eye, f = sim.forward(p.yaw, p.pitch); shake *= Math.exp(-dt * 7); dip *= Math.exp(-dt * 9); const k = shake * .012, n = (a) => Math.sin(clock * a) * k, breathe = p.arms.spec.scope && p.aim > .5 ? .0011 : 0; const b = Math.min(1, Math.hypot(p.vel.x, p.vel.z) / 5) * (1 - p.aim) * (p.ground ? 1 : 0) * (settings.shake ? 1 : 0); camera.position.set(e.x, e.y - dip + Math.sin(p.moved * 4.6) * .02 * b, e.z); camera.up.set(0, 1, 0); camera.lookAt(e.x + f.x, camera.position.y + f.y, e.z + f.z); camera.rotateX(n(71) + Math.sin(clock * 1.1) * breathe); camera.rotateY(n(57) * .8 + Math.sin(clock * .7) * breathe); camera.rotateZ(n(43) * .8 + (p.dead ? .7 * Math.min(1, (1.65 - p.height)) : 0) + (p.sliding > 0 ? -.04 : 0));
    const z = p.arms.spec, a = p.aim * p.aim * (3 - 2 * p.aim), base = settings.fov; camera.fov = base + ((z.scope && p.aim < .82 ? 58 : z.fov) - base) * a + (p.sprinting ? 4 * (hands.run || 0) : 0); if (innerWidth < innerHeight) camera.fov = Math.min(100, camera.fov * 1.18); world.follow(p.pos, p.yaw); const S = world.sunDir;
    if ((G.litT = (G.litT || 0) - dt) <= 0) { G.litT = .12; G.lit = clearLine(sim.solid, { x: e.x, y: e.y - .2, z: e.z }, { x: e.x + S.x * 40, y: e.y + S.y * 40, z: e.z + S.z * 40 }) ? 1 : 0; } camera.updateMatrixWorld(); hands.update(dt, p, innerWidth / innerHeight, G.lit, world.lampAt(p.pos)); G.muzzle.copy(hands.muzzle).applyMatrix4(camera.matrixWorld); G.eject.copy(hands.port).applyMatrix4(camera.matrixWorld);
  }
  camera.updateProjectionMatrix(); camera.updateMatrixWorld(); G.fragMesh.count = Math.min(6, sim.grenades.length); sim.grenades.slice(0, 6).forEach((g, i) => { M4.makeRotationFromEuler(EU.set(g.spin, g.spin * .6, 0)); M4.setPosition(g.p.x, g.p.y, g.p.z); G.fragMesh.setMatrixAt(i, M4); G.fragMesh.instanceMatrix.needsUpdate = true; });
  heli(dt); fx.tracers(sim, G.muzzle); fx.update(dt); G.nv += ((G.nvg && !p.dead ? 1 : 0) - G.nv) * Math.min(1, dt * 14); const over = sim.mission.phase === 'won' && G.endAt != null; G.fade += ((over && G.endAt < .9 ? 0 : 1) - G.fade) * Math.min(1, dt * 5); const hp = p.vitals.hp / p.vitals.max;
  renderer.info.reset(); post.render(scene, camera, !menu && hands.root.visible ? hands : null, { night: world.night ? 1 : 0, nvg: menu || G.nv < .5 ? 0 : (G.gain += ((world.night ? world.lampsOut ? 16 : 5.5 : .8) - G.gain) * Math.min(1, dt * 2)), t: clock % 60, hurt: menu ? 0 : p.dead ? 1 : Math.max(0, .75 - hp) * 1.2, fade: G.fade * (G.nv > .02 && G.nv < .98 ? Math.abs(G.nv * 2 - 1) : 1) });
}
const still = (i) => ({ ...i, turn: 0, look: 0, jump: false, crouch: false, reload: false, frag: false, melee: false, order: false, weapon: null });
let then = 0;
function frame(now) {
  requestAnimationFrame(frame); const real = Math.min(.1, (now - then) / 1000 || .016); then = now; if (!G) return; const panel = PANELS.find((k) => !$(k).hidden); if (panel) input.menu($(panel), real); if (document.hidden) return; sound.music(real, mood()); if (state === 'paused') return;
  if (state === 'play') { const p = G.sim.player, i = input.read(real, camera.fov / settings.fov, p.arms.index, p.arms.guns.length, p.aim); if (state !== 'play') return; if (i.nvg) { G.nvg = !G.nvg; sound.ping(G.nvg ? 2600 : 1500, .05, .18, null, G.nvg ? 1.6 : .6); } p.lookX = i.turn; p.lookY = i.look; const steps = Math.ceil(real / .0251); for (let k = 0; k < steps; k++) { G.sim.step(real / steps, k ? still(i) : i); events(G.sim.drain()); } sound.listen(p.eye, G.sim.forward(p.yaw, 0)); if (G.endAt != null && (G.endAt -= real) <= 0) { G.endAt = null; finish(); } }
  adapt(real); draw(real); if (state === 'play') hud.update(real, G.sim, camera, project, input); // resizing clears the canvas, so adapt first
}
/** On automatic quality, trade resolution first, then effects, for a steady frame rate. */
function adapt(dt) {
  const q = speed; q.ms += (dt * 1000 - q.ms) * .04; if (settings.quality !== 'auto') return; if (q.ms > 22) { q.slow += dt; q.fast = 0; } else { q.slow = 0; q.fast += q.ms < 14 ? dt : 0; }
  if (q.slow > 1.5) { q.slow = 0; if (q.tier === 'high' && q.ratio <= Math.max(.85, TOP * .7)) q.tier = 'medium'; else if (q.tier === 'medium' && q.ratio <= .7) q.tier = 'low'; else if (q.ratio > .55) q.ratio = Math.max(.55, q.ratio * .84); else if (G.world.sun.shadow.mapSize.x > 1024) { const s = G.world.sun.shadow; s.mapSize.set(1024, 1024); s.map?.dispose(); s.map = null; } else return; size(); }
  if (q.fast > 14 && q.ratio < TOP) { q.ratio = Math.min(TOP, q.ratio * 1.1); q.fast = 0; size(); }
}

// ---- Menus ------------------------------------------------------------------------
hud.onSay = () => sound.radio();
function menu() { create({ op: last.op }); state = 'menu'; show('menu'); paint(); }
function paint() {
  const op = OPS[last.op], r = records[`${op.id}.${last.mode}.${last.difficulty}`]; $('place').textContent = op.place; $('brief').textContent = last.mode === 'endless' ? 'No objectives and no relief. Hold this ground for as many waves as you can.' : op.brief; $('best').textContent = !r ? '' : last.mode === 'endless' ? `Best: wave ${r.wave}, ${r.score.toLocaleString()} points` : `Best: ${Math.floor(r.time / 60)}:${String(r.time % 60).padStart(2, '0')}, ${r.score.toLocaleString()} points`;
  for (const [id, key] of [['ops', 'op'], ['modes', 'mode'], ['levels', 'difficulty']]) $(id).querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.value === last[key])); $('keys').replaceChildren(...[[['up', 'left', 'down', 'right'].map((k) => keyName(settings.keys[k])).join(' '), 'Move'], ['Mouse', 'Look, fire, right button to aim'], ...['sprint', 'jump', 'crouch', 'use', 'reload', 'frag', 'melee', 'order'].map((k) => [keyName(settings.keys[k]), ACTIONS.find((a) => a[0] === k)[1]]), ['1 to 4', 'Weapons']].flatMap(([a, b]) => [el('dt', a), el('dd', b)]));
}
$('ops').append(...Object.values(OPS).map((o) => el('button', o.name, { value: o.id }))); $('modes').append(el('button', 'Mission', { value: 'mission' }), el('button', 'Endless', { value: 'endless' })); $('levels').append(...Object.entries(DIFFICULTY).map(([k, d]) => el('button', d.name, { value: k })));
for (const [id, key] of [['ops', 'op'], ['modes', 'mode'], ['levels', 'difficulty']]) $(id).onclick = (e) => { const b = e.target.closest('button'); if (!b || last[key] === b.value) return; last[key] = b.value; save(); if (key === 'op' && kit) create({ op: last.op }); paint(); };
let back = 'menu'; const open = (id) => { back = state === 'paused' ? 'paused' : 'menu'; if (id === 'options') options(); show(id); $(id).querySelector('button,input,select')?.focus(); };
document.querySelectorAll('[data-open]').forEach((b) => { b.onclick = () => open(b.dataset.open); }); document.querySelectorAll('[data-back]').forEach((b) => { b.onclick = () => { if ($('options').hidden === false || $('credits').hidden === false) { paint(); show(back); } else resume(); }; }); document.querySelectorAll('[data-menu]').forEach((b) => { b.onclick = menu; });
$('start').onclick = () => play(); $('again').onclick = $('restart').onclick = () => play({ op: G.sim.op.id, endless: G.sim.endless }); $('retry').onclick = () => play({ op: G.sim.op.id, endless: false, step: G.retry }); $('resume').onclick = resume;
function options() {
  const row = (name, input_) => { const l = el('label', ''); l.append(el('span', name), input_); return l; }, range = (key, min, max, step) => { const i = el('input', '', { type: 'range', min, max, step }); i.value = settings[key]; i.oninput = () => { settings[key] = +i.value; apply(); }; return i; }, check = (key) => { const i = el('input', '', { type: 'checkbox', checked: settings[key] }); i.onchange = () => { settings[key] = i.checked; apply(); }; return i; };
  const pick = el('select', ''); for (const [v, n] of [['auto', 'Automatic'], ['high', 'High'], ['medium', 'Medium'], ['low', 'Low']]) pick.append(el('option', n, { value: v })); pick.value = settings.quality; pick.onchange = () => { settings.quality = pick.value; quality(); apply(); };
  $('sliders').replaceChildren(row('Look speed', range('sens', .3, 2.5, .05)), row('Look speed when aiming', range('aimSens', .3, 2, .05)), row('Field of view', range('fov', 60, 100, 1)), row('Sound', range('volume', 0, 1, .05)), row('Music', range('music', 0, 1, .05)), row('Graphics', pick), row('Invert up and down', check('invert')), row('Aim stays on when clicked', check('toggleAim')), row('Screen shake', check('shake')), row('Subtitles', check('subtitles')), row('Aim assist on touch and controller', check('assist')));
  $('binds').replaceChildren(...ACTIONS.map(([id, name]) => { const b = el('button', keyName(settings.keys[id])); b.onclick = () => { b.textContent = 'Press a key'; const done = (e) => { e.preventDefault(); e.stopPropagation(); removeEventListener('keydown', done, true); if (e.code && e.code !== 'Escape') { const clash = ACTIONS.find((a) => settings.keys[a[0]] === e.code); if (clash) settings.keys[clash[0]] = settings.keys[id]; settings.keys[id] = e.code; apply(); } options(); }; addEventListener('keydown', done, true); }; return row(name, b); }));
}
function apply() { sound.levels(settings.volume, settings.music); save(); }
$('defaults').onclick = () => { resetSettings(); quality(); apply(); options(); };

quality(); apply(); paint();
loadBody('./soldier.json').then((k) => { kit = k; menu(); document.body.classList.remove('loading'); $('start').disabled = false; $('start').textContent = 'Start'; requestAnimationFrame(frame); }).catch((e) => { console.error(e); $('start').textContent = 'Could not load. Refresh to try again.'; });
