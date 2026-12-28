// The operations: maps, enemies, objectives and radio traffic. Add one here and the menu, HUD, AI and renderer pick it up.
import { box, building, wall } from './layout.js';
const ammo = (b, x, z) => box(b, x, z, 0, 1.1, .6, .6, 'steel', 'ammo', { ammo: true });

// ---- The port of Dravnik, late afternoon ---------------------------------------
function port() {
  const L = 180, H = 40;
  const b = [], bag = (x, z, sx, sz) => box(b, x, z, 0, sx, sz, 1.15, 'bag'), barrier = (x, z, sx, sz) => box(b, x, z, 0, sx, sz, 1.1, 'concrete', 'barrier');
  const tin = (x, z, tint) => building(b, x, z, 12, 5, 2.6, .05, 'tin', { windows: false, look: 'container', tint });
  const shut = (x, z, tint, sx = 12, sz = 2.5, y = 0) => box(b, x, z, y, sx, sz, 2.6, 'steel', 'container', { tint });
  const crate = (x, z, y = 0) => box(b, x, z, y, 1, 1, 1, 'wood', 'crate', { loose: true });
  box(b, L / 2, 0, -2, L + 60, H * 2, 2, 'earth', 'ground');
  // Quay edge is open to the sea behind an invisible barrier; the other sides are walled.
  box(b, L / 2, -H - .5, 0, L, 1, 12, 'steel', 'none');
  box(b, L / 2, H, 0, L, .5, 4, 'concrete', 'perimeter');
  box(b, 0, 0, 0, .5, H * 2, 4, 'concrete', 'perimeter'); box(b, L, 0, 0, .5, H * 2, 4, 'concrete', 'perimeter');

  // Approach road
  box(b, 12, 0, 0, 2.5, 8, 3, 'steel', 'truck'); shut(12, 9.5, 0x35506b, 6); box(b, 12, -7.5, 0, 3, 3, 2, 'wood', 'crate');
  barrier(18, -4, .6, 4); barrier(23, 6, .6, 5); box(b, 30, -9, 0, 4.6, 2, 1.45, 'steel', 'car'); barrier(35, 3, .6, 4);
  building(b, 28, 24, 12, 9, 3.4, .25, 'concrete'); building(b, 30, -26, 10, 8, 3, .1, 'wood');
  crate(20, -6); crate(20, -7.1); crate(20, -6.5, 1); crate(36, 14); crate(37.2, 14.3);

  // Checkpoint
  bag(46, -6, .7, 6); bag(46, 7, .7, 6); bag(49, 10.3, 6, .7); building(b, 54, 14, 6, 6, 2.8, .1, 'wood');
  shut(56, -10, 0x6b3a2a, 6); box(b, 60, -3.4, 0, .7, 4, 1.15, 'bag'); barrier(52, -20, 5, .6);

  // Container yard
  tin(70, -14, 0x8a3b26); tin(76, 8, 0x2f5d62); tin(84, -26, 0x9a7a2c); shut(68, 24, 0x3d4b57); shut(68, 27, 0x7b3024); shut(68, 24, 0x9a7a2c, 12, 2.5, 2.6);
  shut(90, -8, 0x54606a, 2.5, 6); barrier(84, -3, .6, 5); shut(64, -30, 0x2f5d62); shut(84, 30, 0x8a3b26); shut(84, 30, 0x3d4b57, 12, 2.5, 2.6);
  for (const i of [0, 1, 2]) { crate(64 + i * 1.3, 1); crate(90, 18 + i * 1.4); } crate(64.6, 1, 1); crate(90, 18.7, 1);

  // Radar compound, gates on three sides
  wall(b, 'z', 98, -22, 34, 3, .4, 'concrete', [[1, 10, 0, 3]], 'compound'); wall(b, 'x', -22, 98, 136, 3, .4, 'concrete', [], 'compound');
  wall(b, 'x', 34, 98, 136, 3, .4, 'concrete', [[104, 3, 0, 3]], 'compound'); wall(b, 'z', 136, -22, 34, 3, .4, 'concrete', [[4, 8, 0, 3]], 'compound');
  box(b, 115, 10, 0, 5, 3, 2.2, 'steel', 'radar', { target: true }); ammo(b, 104.6, 8); ammo(b, 58, 16); ammo(b, 131, 6);
  bag(106, 2, .7, 5); bag(107, 18, 5, .7); bag(123, 4, .7, 5); bag(124, 14, .7, 5); barrier(114, 1, 5, .6);
  building(b, 112, -13, 11, 8, 3.2, .25, 'concrete'); building(b, 126, 26, 10, 8, 3.2, .25, 'concrete');
  crate(119, 17); crate(120.1, 17.2); crate(119.4, 17, 1); shut(130, -16, 0x4a5540, 6);

  // Counterattack route and landing zone
  barrier(146, 5, .6, 6); shut(150, 20, 0x54606a, 6); barrier(148, -14, 5, .6); barrier(164, 6, .6, 8); shut(166, 30, 0x7b3024); shut(172, -12, 0x35506b, 2.5, 6);
  b.forEach((q, i) => { q.id = i; });
  return b;
}
const portWave = (n) => [[176, 12, 'ak12'], [176, 4, 'ak12'], [176, -4, n ? 'pkp' : 'ak12'], [174, 28, 'ak12'], ...(n === 2 ? [[176, 22, 'svd']] : [])];

// ---- Vetka rail yard, night rain --------------------------------------------------
export const TRACKS = [-12, -6, 4, 10, 16];
function rail() {
  const L = 200, H = 35, b = [], bag = (x, z, sx, sz) => box(b, x, z, 0, sx, sz, 1.15, 'bag'), barrier = (x, z, sx, sz) => box(b, x, z, 0, sx, sz, 1.1, 'concrete', 'barrier');
  const crate = (x, z, y = 0) => box(b, x, z, y, 1, 1, 1, 'wood', 'crate', { loose: true }), shut = (x, z, tint, sx = 12, sz = 2.5, y = 0) => box(b, x, z, y, sx, sz, 2.6, 'steel', 'container', { tint });
  box(b, L / 2, 0, -2, L + 60, H * 2, 2, 'earth', 'ground');
  for (const z of [-H, H]) box(b, L / 2, z, 0, L, .5, 4, 'concrete', 'perimeter'); for (const x of [0, L]) box(b, x, 0, 0, .5, H * 2, 4, 'concrete', 'perimeter');
  // Wagons stand on their wheels, so a crouching rifleman can see and shoot underneath
  const T = [0x6b3a2a, 0x3f4a3a, 0x5b5f63, 0x7a5a2c], wagon = (x, z, i) => { box(b, x, z, 1, 13, 2.9, 2.9, 'steel', i % 3 === 2 ? 'tanker' : 'wagon', { tint: T[i % 4] }); for (const s of [-4.6, 4.6]) box(b, x + s, z, 0, 2.4, 2.2, 1, 'steel', 'bogie'); };
  [[36, 51, 82, 97, 128, 143], [44, 74, 89, 120], [30, 45, 76, 106, 121], [60, 90, 105, 136], [52, 67, 98, 113]].forEach((row, t) => row.forEach((x, i) => wagon(x, TRACKS[t], i + t)));
  // Approach and signal box
  shut(17, -24, 0x3d4b57, 2.5, 9); shut(21, -10, 0x54606a, 6); box(b, 26, -27, 0, 5, 1.4, 1.2, 'wood', 'sleepers'); box(b, 30, -19, 0, 4, 1.4, 1.2, 'wood', 'sleepers'); building(b, 47, -25, 9, 7, 3.2, .25, 'concrete'); bag(41, -18.5, .7, 4); bag(56, -19, 4, .7); crate(35, -24); crate(35.2, -25.1); crate(35.1, -24.5, 1); barrier(22, 6, .6, 5); barrier(20, 22, .6, 5);
  // Relay station
  building(b, 88, -27, 8, 7, 3.2, .25, 'concrete'); box(b, 96, -24.6, 0, 2.2, .8, 2, 'steel', 'cabinet'); barrier(84, -18, 5, .6); bag(100, -19, .7, 4); shut(70, -28, 0x35506b); ammo(b, 91, -21.6);
  // Goods shed and the middle road
  building(b, 88, 27, 20, 9, 4.2, .25, 'concrete'); crate(84, 27); crate(85.1, 27.2); crate(84.5, 27, 1); bag(62, -1, .7, 4); barrier(98, -1, .6, 4); bag(112, -1.2, .7, 3); shut(116, 27, 0x6b3a2a); shut(40, 27, 0x5b5f63); barrier(68, 22, 5, .6);
  // Loading yard with the launcher
  box(b, 162, 6, 0, 11, 3.1, 3.3, 'steel', 'launcher', { target: true }); bag(150, -2, .7, 6); bag(150, 13, .7, 6); barrier(160, -6, 5, .6); barrier(166, 17, 5, .6); shut(172, -16, 0x3f4a3a); shut(174, 24, 0x54606a); shut(148, 27, 0x7a5a2c, 6); box(b, 184, -26, 0, 7, 7, 7, 'steel', 'silo'); box(b, 184, 10, 0, 2.5, 8, 3, 'steel', 'truck'); ammo(b, 146, 5); crate(168, -4); crate(169.1, -4.2); crate(154, 18); bag(136, -20, .7, 5);
  // The ride out
  box(b, 60, 31.6, 0, 4.8, 2.1, 1.9, 'steel', 'humvee');
  b.forEach((q, i) => { q.id = i; }); return b;
}

export const OPS = {
  port: {
    id: 'port', name: 'Harbor Light', place: 'Port of Dravnik, 17:40', brief: 'Take the checkpoint, destroy the radar, and get your team to the quay.', length: 180, half: 40, build: port, sky: 'dusk', par: 210,
    start: { x: 6, z: 0 }, loadout: ['m4', 'm249', 'm110', 'm17'], ride: 'helicopter', sight: 1,
    hello: ['Anvil', 'Ranger element, you are clear to move. Checkpoint first.'],
    groups: { gate: { until: 0, list: [[49, -6, 'ak12'], [49, 7, 'ak12'], [62, -3, 'pkp'], [59, 19, 'ak12']] }, yard: { until: 1, list: [[80, -9, 'ak12'], [82, 14, 'ak12'], [109, 2, 'pkp'], [107, 21, 'ak12'], [120, -5, 'ak12'], [127, 14, 'svd'], [95, -14, 'ak12']] } },
    steps: [
      { id: 'clear', kind: 'clear', group: 'gate', goal: 'Clear the checkpoint', at: { x: 52, y: 2, z: 0 }, lost: 'The checkpoint is still standing.' },
      { id: 'plant', kind: 'use', start: { x: 58, z: 3 }, at: { x: 115, y: 3.4, z: 10 }, r: 4.5, seconds: 4, goal: 'Plant a charge on the radar', prompt: 'plant the charge', lost: 'The radar is still running.', say: ['Cole', 'Checkpoint clear. Radar is through the container yard.'] },
      { id: 'defend', kind: 'hold', start: { x: 110, z: 10 }, at: { x: 115, y: 3.4, z: 10 }, seconds: 90, goal: 'Hold until the charge blows', warn: 'Get clear of the radar', lost: 'The charge was cut before it could blow.', say: ['Anvil', 'Good arm on the charge. Hold ninety seconds.'], effect: 'blast',
        waves: [{ t: 0, list: portWave(0), say: ['Reyes', 'Contact east! They want that radar back.'] }, { t: 28, list: portWave(1), say: ['Reyes', 'More of them, east gate. Machine gun!'] }, { t: 56, list: portWave(2), say: ['Reyes', 'Last push! Watch for a marksman.'] }] },
      { id: 'extract', kind: 'reach', start: { x: 120.5, z: 12.5 }, at: { x: 160, y: 2, z: -26 }, r: 5, goal: 'Reach the landing zone', lost: 'The radar is down, but you missed the ride home.', say: ['Anvil', 'Radar is down. Birds inbound to the quay. Move!'] },
    ],
    won: ['Anvil', 'Wheels up. Outstanding work, Rangers.'], debrief: 'The radar is down and the strait is open.',
    endless: { start: { x: 113, z: 4 }, spawns: [[176, 12], [176, -4], [174, 28], [150, -30], [70, -34], [66, 20], [60, 6], [102, 38]] },
  },
  rail: {
    id: 'rail', name: 'Cold Iron', place: 'Vetka rail yard, 02:15', brief: 'Slip in under the rain, cut the power, rig the missile launcher, and drive out before it goes up.', length: 200, half: 35, build: rail, sky: 'night', par: 190,
    start: { x: 6, z: -24 }, loadout: ['m4s', 'm110', 'm249', 'm17'], ride: 'truck', sight: .5,
    hello: ['Anvil', 'They cannot see far in this rain. Keep it quiet as long as you can.'],
    groups: { post: { until: 0, list: [[43, -18.5, 'ak12'], [56, -21, 'ak12'], [47, -25, 'ak12']] }, yard: { until: 2, list: [[66, -9, 'ak12'], [80, -21, 'ak12'], [103, -20, 'ak12'], [92, -1, 'pkp'], [124, -1, 'ak12'], [114, 6.8, 'ak12'], [146, -2, 'pkp'], [147, 14, 'ak12'], [168, 0, 'ak12'], [170, 13, 'svd']] } },
    steps: [
      { id: 'clear', kind: 'clear', group: 'post', goal: 'Clear the signal box', at: { x: 47, y: 3.6, z: -21 }, lost: 'The signal box still has eyes on the yard.' },
      { id: 'power', kind: 'use', start: { x: 58, z: -16 }, at: { x: 96, y: 2.4, z: -24 }, r: 3, seconds: 3, goal: 'Cut the power at the relay', prompt: 'cut the power', lost: 'The yard is still lit up.', say: ['Cole', 'Signal box is ours. Relay station is straight down the fence.'], effect: 'dark' },
      { id: 'rig', kind: 'use', start: { x: 104, z: -22 }, at: { x: 162, y: 4, z: 6 }, r: 7.5, seconds: 4, goal: 'Rig the launcher', prompt: 'rig the launcher', lost: 'The launcher is still in play.', say: ['Anvil', 'Yard is dark. Launcher is at the east end.'] },
      { id: 'escape', kind: 'reach', start: { x: 152, z: 4 }, at: { x: 60, y: 2, z: 28 }, r: 4.5, limit: 75, goal: 'Get to the truck', lost: 'The charge went off before you were clear.', say: ['Cole', 'Seventy-five seconds on the fuse. Back to the truck, go!'],
        waves: [{ t: 0, list: [[194, 4, 'ak12'], [194, -8, 'ak12'], [120, 21, 'ak12']] }, { t: 14, list: [[194, 20, 'ak12'], [104, 21, 'ak12'], [70, -1, 'ak12']], say: ['Reyes', 'They are cutting us off! Push through!'] }] },
    ],
    won: ['Cole', 'Everybody in. Hit it.'], finale: 'blast', debrief: 'The launcher is scrap and the yard is dark.',
    endless: { start: { x: 154, z: 2 }, spawns: [[194, 4], [194, -14], [130, -30], [120, 21], [126, -1], [194, 30], [104, -16], [140, 30]] },
  },
};
