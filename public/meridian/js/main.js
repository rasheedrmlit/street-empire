import * as THREE from 'three';
import { Sim } from './sim.js';
import { EXIT, clearLine } from './layout.js';
import { DIFFICULTY } from './weapons.js';
import { Port, SUN, helicopter } from './view/port.js';
import { Effects } from './view/effects.js';
import { Hands } from './view/hands.js';
import { SoldierView, loadBody } from './view/soldiers.js';
import { Sound } from './audio.js';
import { Input } from './input.js';
import { Hud } from './hud.js';

const $ = (id) => document.getElementById(id), canvas = $('view'), store = { get: (k) => { try { return localStorage.getItem('meridian.' + k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem('meridian.' + k, v); } catch { /* private mode */ } } };
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .74; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.autoClear = false; renderer.info.autoReset = false;
const camera = new THREE.PerspectiveCamera(72, 1, .05, 5000), sound = new Sound(), hud = new Hud(), V = new THREE.Vector3(); let state = 'loading', kit, G = null, ratio = Math.min(devicePixelRatio || 1, 1.75), slow = 0, fast = 0, difficulty = DIFFICULTY[store.get('difficulty')] ? store.get('difficulty') : 'regular', shake = 0, dip = 0, clock = 0, slowMs = 0;
const input = new Input(canvas, { onPause: () => pause(), onUnlock: () => { $('nolock').hidden = false; setTimeout(() => { $('nolock').hidden = true; }, 6000); } });

function size() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener('resize', size); size();

/** Build a fresh game. The menu uses one too, so the port is alive behind the title. */
function create(phase) {
  if (G) { G.scene.traverse((o) => { o.geometry?.dispose?.(); }); G.views.forEach((v) => v.dispose()); G.scene.environment?.dispose(); } hud.queue = []; hud.sayT = 0;
  const sim = new Sim({ phase, difficulty }), scene = new THREE.Scene(), port = new Port(renderer, scene, sim), fx = new Effects(scene), hands = new Hands(kit, scene.environment);
  G = { sim, scene, port, fx, hands, views: new Map(), frags: [], heli: null, muzzle: new THREE.Vector3(), eject: new THREE.Vector3(), kick: 0 };
  fx.column({ x: 146, y: .5, z: 47 }, [.13, .12, .115], 2.2, 2.2); fx.column({ x: 30, y: .8, z: -9.5 }, [.2, .19, .18], 2, .5); if (phase === 'extract') sim.destroyRadar(); if (phase === 'defend') sim.say('Anvil', 'Charge is set. Hold ninety seconds.');
  const g = new THREE.SphereGeometry(.034, 12, 10).scale(1, 1.12, 1); G.fragMesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0x39422c, roughness: .6 }), 4); G.fragMesh.count = 0; G.fragMesh.frustumCulled = false; scene.add(G.fragMesh); if (location.hash === '#debug') window.__game = { sim, G, input, renderer, camera, play, state: () => state };
}
function show(id) { for (const k of ['menu', 'paused', 'over']) $(k).hidden = k !== id; document.body.classList.toggle('playing', !id); }
function play(phase = 'clear') { sound.start(); create(phase); state = 'play'; show(null); input.reset(); input.active = true; input.lock(); if (phase === 'clear') { hud.say('Anvil', 'Ranger element, you are clear to move. Checkpoint first.'); } }
function pause() { if (state !== 'play') return; state = 'paused'; input.release(); show('paused'); sound.rotor(0); $('resume').focus(); }
function resume() { state = 'play'; show(null); input.reset(); input.active = true; input.lock(); }
function finish() {
  const { sim } = G, won = sim.mission.phase === 'won', s = sim.stats, t = Math.round(sim.time), mm = (n) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`; state = 'over'; input.release(); sound.rotor(0); $('over-title').textContent = won ? 'Mission complete' : 'Killed in action'; const best = +store.get('best.' + difficulty) || 0; if (won && G.full && (!best || t < best)) store.set('best.' + difficulty, t);
  $('over-text').textContent = won ? 'The radar is down and the strait is open.' : { clear: 'The checkpoint is still standing.', plant: 'The radar is still running.', defend: 'The charge was cut before it could blow.', extract: 'The radar is down, but you missed the ride home.' }[sim.mission.failedAt]; const acc = s.shots ? Math.round(100 * Math.min(s.hits, s.shots) / s.shots) : 0; const rows = [['Kills', s.kills], ['Head shots', s.heads], ['Accuracy', acc + '%'], ['Time', mm(t)]]; if (won && G.full) rows.push(['Best time', mm(best ? Math.min(best, t) : t)]); $('stats').replaceChildren(...rows.flatMap(([a, b]) => [Object.assign(document.createElement('dt'), { textContent: a }), Object.assign(document.createElement('dd'), { textContent: b })])); const retry = !won && sim.mission.failedAt !== 'clear'; $('retry').hidden = !retry; $('again').textContent = won ? 'Play again' : 'Restart mission'; G.retry = sim.mission.failedAt; show('over'); (retry ? $('retry') : $('again')).focus();
}

function events(list) {
  const { sim, fx } = G, p = sim.player; for (const e of list) switch (e.type) {
    case 'shot': { const v = G.views.get(e.shooter), id = e.shooter.arms.gun.id; if (e.mine) { fx.muzzle(G.muzzle, e.d, e.weapon.kg > 6 ? 1.2 : 1, true); fx.shell(G.eject, { x: -Math.sin(p.yaw), z: Math.cos(p.yaw) }); G.hands.kick = Math.min(1.4, G.hands.kick + .8); shake = Math.min(1, shake + (e.weapon.scope ? .3 : .11)); sound.shot(id, null, true); } else { if (v) fx.muzzle(v.muzzle, e.d, 1); sound.shot(id, e.p); } break; }
    case 'impact': fx.impact(e); if (!e.exit) sound.impact(e); break; case 'flesh': if (!e.you) fx.flesh(e.p, e.d); break; case 'whiz': sound.whiz(e.p, e.q); shake = Math.min(1, shake + .08); break;
    case 'trail': (fx.ended ||= []).push(e.b); break; case 'mark': hud.mark(e.kill, e.head); sound.mark(e.kill); break; case 'kill': if (e.mine) hud.feed(e.head ? 'Head shot' : 'Enemy down'); break;
    case 'hurt': hud.hurt(p, e.from); sound.hurt(); shake = Math.min(1.4, shake + .3); break; case 'explode': { fx.explode(e.p, e.big); sound.explode(e.p); const d = Math.hypot(e.p.x - p.pos.x, e.p.z - p.pos.z); shake = Math.min(2.5, shake + (e.big ? 50 : 16) / (4 + d)); break; }
    case 'step': sound.step(e.run, e.quiet); break; case 'land': dip = Math.min(.16, e.v * .02); sound.step(true); break; case 'slide': sound.play(sound.noise, { gain: .25, cut: 900, len: .6 }); break; case 'reload': sound.reload(p.arms.gun.id, e.mine, e.p); break; case 'empty': sound.tick(.25, 3000); break; case 'swap': sound.tick(.18, 1500, .1, .06); break; case 'throw': sound.tick(.2, 1200, 0, .1); break; case 'clink': sound.ping(2300, .12, .06, e.p); break;
    case 'say': hud.say(e.who, e.text); break; case 'phase': if (e.phase === 'won') { G.wonAt = 2.2; } if (e.phase === 'extract') callHeli(); break; case 'died': G.wonAt = 2.4; input.fire = false; break;
  }
}
function callHeli() { if (G.heli) return; G.heli = helicopter(G.port.mats.paint); G.heli.t = 0; G.scene.add(G.heli); G.fx.column({ x: EXIT.x + 5.5, y: .1, z: EXIT.z + 4 }, [.16, .42, .16], 9, .5); }
function heli(dt) {
  const h = G.heli; if (!h) return; h.t += dt; const k = Math.min(1, h.t / 15), e = 1 - (1 - k) ** 3, up = G.sim.mission.phase === 'won' ? Math.max(0, h.t - (h.off ||= h.t)) : 0; h.position.set(EXIT.x + 9 * e + (1 - e) * 110, (1 - e) * 42 + .15 + up * up * 1.5 + Math.sin(h.t * 1.3) * .08 * (1 - e + .1), EXIT.z - 6 * e - (1 - e) * 190); h.rotation.set((1 - e) * .16, -.5 + (1 - e) * 2.2, 0); h.rotor.rotation.y += dt * 29; h.tail.rotation.x += dt * 44; const d = Math.hypot(h.position.x - G.sim.player.pos.x, h.position.z - G.sim.player.pos.z); sound.rotor(state === 'play' ? Math.min(.55, 9 / (d + 8)) : 0);
  if (k > .8 && Math.random() < dt * 22) { const a = Math.random() * 6.3; G.fx.smoke.add({ x: h.position.x + Math.cos(a) * 5, y: .2, z: h.position.z + Math.sin(a) * 5 }, { x: Math.cos(a) * 7, y: .6, z: Math.sin(a) * 7 }, .4, 2, 1, [.6, .53, .44], .2, 1.4, .2); }
}
/** World point to screen pixels, or null when behind the camera. */
function project(p) { V.set(p.x, p.y, p.z).project(camera); if (V.z > 1) return null; const x = (V.x * .5 + .5) * innerWidth, y = (-V.y * .5 + .5) * innerHeight; return x < 24 || x > innerWidth - 24 || y < 60 || y > innerHeight - 40 ? null : { x, y }; }

function draw(dt) {
  const { sim, scene, port, fx, hands } = G, p = sim.player, menu = state === 'menu'; port.update(dt, sim); clock += dt;
  for (const s of sim.soldiers) { let v = G.views.get(s); if (!v) { v = new SoldierView(kit, scene, s, G.views.size); G.views.set(s, v); } if (s.dead && s.deadFor > 25) { v.dispose(); G.views.delete(s); sim.soldiers.splice(sim.soldiers.indexOf(s), 1); continue; } v.update(dt, menu ? { x: 35, z: 0 } : p.pos); }
  if (menu) { const t = clock * .045; camera.fov = innerWidth < innerHeight ? 62 : 44; camera.position.set(35.5 + Math.sin(t) * 1.2, 1.75, -1.6 + Math.sin(t * .7) * .5); camera.lookAt(62, 2.6, 5.5 + Math.sin(t) * 1.5); port.follow({ x: 34, z: 2 }, 0); }
  else {
    const e = p.eye, f = sim.forward(p.yaw, p.pitch); shake *= Math.exp(-dt * 7); dip *= Math.exp(-dt * 9); const k = shake * .012, n = (a) => Math.sin(clock * a) * k, breathe = p.arms.spec.scope && p.aim > .5 ? .0011 : 0; const b = Math.min(1, Math.hypot(p.vel.x, p.vel.z) / 5) * (1 - p.aim) * (p.ground ? 1 : 0); camera.position.set(e.x, e.y - dip + Math.sin(p.moved * 4.6) * .02 * b, e.z); camera.up.set(0, 1, 0); camera.lookAt(e.x + f.x, camera.position.y + f.y, e.z + f.z); camera.rotateX(n(71) + Math.sin(clock * 1.1) * breathe); camera.rotateY(n(57) * .8 + Math.sin(clock * .7) * breathe); camera.rotateZ(n(43) * .8 + (p.dead ? .7 * Math.min(1, (1.65 - p.height)) : 0) + (p.sliding > 0 ? -.04 : 0));
    const z = p.arms.spec, a = p.aim * p.aim * (3 - 2 * p.aim); camera.fov = 72 + ((z.scope && p.aim < .82 ? 58 : z.fov) - 72) * a + (p.sprinting ? 4 * (hands.run || 0) : 0); if (innerWidth < innerHeight) camera.fov = Math.min(95, camera.fov * 1.18); port.follow(p.pos, p.yaw);
    if ((G.litT = (G.litT || 0) - dt) <= 0) { G.litT = .12; G.lit = clearLine(sim.solid, { x: e.x, y: e.y - .2, z: e.z }, { x: e.x + SUN.x * 40, y: e.y + SUN.y * 40, z: e.z + SUN.z * 40 }) ? 1 : 0; } camera.updateMatrixWorld(); hands.update(dt, p, innerWidth / innerHeight, G.lit); G.muzzle.copy(hands.muzzle).applyMatrix4(camera.matrixWorld); G.eject.copy(hands.port).applyMatrix4(camera.matrixWorld);
  }
  camera.updateProjectionMatrix(); camera.updateMatrixWorld(); G.fragMesh.count = Math.min(4, sim.grenades.length); sim.grenades.slice(0, 4).forEach((g, i) => { const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(g.spin, g.spin * .6, 0)); m.setPosition(g.p.x, g.p.y, g.p.z); G.fragMesh.setMatrixAt(i, m); G.fragMesh.instanceMatrix.needsUpdate = true; });
  heli(dt); fx.tracers(sim, G.muzzle); fx.update(dt); renderer.info.reset(); renderer.clear(); renderer.render(scene, camera); if (!menu && hands.root.visible) { renderer.clearDepth(); renderer.render(hands.scene, hands.camera); }
}
let then = 0;
function frame(now) {
  requestAnimationFrame(frame); const real = Math.min(.1, (now - then) / 1000 || .016); then = now; if (!G || state === 'paused' || state === 'over' && document.hidden) return;
  if (state === 'play') { const p = G.sim.player, i = input.read(real, camera.fov / 72, p.arms.index, p.arms.guns.length); p.lookX = i.turn; p.lookY = i.look; const steps = Math.ceil(real / .0251); for (let k = 0; k < steps; k++) { G.sim.step(real / steps, k ? { ...i, turn: 0, look: 0, jump: false, crouch: false, reload: false, frag: false, weapon: null } : i); events(G.sim.drain()); } sound.listen(p.eye, G.sim.forward(p.yaw, 0)); if (G.wonAt != null && (G.wonAt -= real) <= 0) { G.wonAt = null; finish(); } }
  adapt(real); draw(real); if (state === 'play') hud.update(real, G.sim, camera, project); // resizing clears the canvas, so adapt first
}
/** Trade resolution for smoothness on slower machines. */
function adapt(dt) { if (document.hidden) return; slowMs += (dt * 1000 - slowMs) * .04; if (slowMs > 24) { slow += dt; fast = 0; } else { slow = 0; fast += slowMs < 14 ? dt : 0; } if (slow > 1.5 && ratio > .6) { ratio = Math.max(.6, ratio * .82); slow = 0; size(); } else if (slow > 3 && ratio <= .6 && G.port.sun.shadow.mapSize.x > 1024) { G.port.sun.shadow.mapSize.set(1024, 1024); G.port.sun.shadow.map?.dispose(); G.port.sun.shadow.map = null; slow = 0; } if (fast > 12 && ratio < Math.min(devicePixelRatio || 1, 1.75)) { ratio = Math.min(Math.min(devicePixelRatio || 1, 1.75), ratio * 1.12); fast = 0; size(); } }

hud.onSay = () => sound.radio();
const levels = () => { $('levels').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.level === difficulty)); };
$('levels').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; difficulty = b.dataset.level; store.set('difficulty', difficulty); levels(); }); levels();
const full = () => { play('clear'); G.full = true; }; $('start').onclick = full; $('again').onclick = full; $('retry').onclick = () => play(G.retry); $('resume').onclick = resume; $('restart').onclick = full; $('pause-key').onclick = pause; for (const b of document.querySelectorAll('[data-menu]')) b.onclick = () => { create('clear'); state = 'menu'; show('menu'); };
const sens = $('sens'); sens.value = store.get('sens') || 1; input.sens = +sens.value; sens.oninput = () => { input.sens = +sens.value; store.set('sens', sens.value); }; const mute = $('mute'); mute.checked = store.get('mute') !== '1'; sound.mute(!mute.checked); mute.onchange = () => { sound.mute(!mute.checked); store.set('mute', mute.checked ? '' : '1'); };
loadBody('./soldier.json').then((k) => { kit = k; create('clear'); state = 'menu'; document.body.classList.remove('loading'); $('start').disabled = false; $('start').textContent = 'Start mission'; requestAnimationFrame(frame); }).catch((e) => { console.error(e); $('start').textContent = 'Could not load. Refresh to try again.'; });
