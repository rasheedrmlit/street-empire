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

// ---- Orsk Pass, a mountain village after sunrise --------------------------------
function pass() {
  const L = 220, H = 40, b = [], bag = (x, z, sx, sz) => box(b, x, z, 0, sx, sz, 1.15, 'bag'), barrier = (x, z, sx, sz) => box(b, x, z, 0, sx, sz, 1.1, 'concrete', 'barrier');
  const rock = (x, z, sx, sz, sy) => box(b, x, z, 0, sx, sz, sy, 'concrete', 'rock'), logs = (x, z, sx, sz) => box(b, x, z, 0, sx, sz, 1.3, 'wood', 'logs'), pine = (x, z) => box(b, x, z, 0, .5, .5, 6, 'wood', 'pine'), fence = (x, z, sx, sz) => box(b, x, z, 0, sx, sz, 1.05, 'wood', 'fence'), crate = (x, z, y = 0) => box(b, x, z, y, 1, 1, 1, 'wood', 'crate', { loose: true });
  const cabin = (x, z, w, d) => building(b, x, z, w, d, 2.9, .14, 'wood', { look: 'log', roof: 'gable' });
  box(b, L / 2, 0, -2, L + 60, H * 2, 2, 'earth', 'ground');
  for (const z of [-H, H]) box(b, L / 2, z, 0, L, 1, 1.9, 'earth', 'drift'); for (const x of [0, L]) { box(b, x, -21.5, 0, 1, 37, 1.9, 'earth', 'drift'); box(b, x, 21.5, 0, 1, 37, 1.9, 'earth', 'drift'); box(b, x, 0, 0, .4, 6, 12, 'steel', 'none'); }
  // Forest road and the roadblock
  rock(12, 0, 3.4, 9, 2.7); rock(20, 13, 5, 3.6, 2.2); rock(24, -11, 4, 3, 1.3); logs(30, 7, 5, 1.8); rock(34, -5, 3, 2.4, 1.2); rock(36, 19, 4, 5, 2.4); logs(33, -20, 1.8, 5);
  bag(45, -5.5, .7, 5); bag(45, 5.5, .7, 5); barrier(47, -13, .6, 4); cabin(54, 13, 8, 7); box(b, 56, -8, 0, 4.6, 2, 1.45, 'steel', 'car'); ammo(b, 59.4, 9); crate(50, 9.4); crate(50.1, 8.3);
  // Crash site, with a barn across the road
  box(b, 80.8, -20, 0, 8.8, 2.6, 2.4, 'steel', 'crashed'); box(b, 73.2, -20, 0, 6.4, 1, 1.9, 'steel', 'none'); rock(68, -11, 3, 3, 1.3); rock(90, -14, 3.4, 3, 1.3); logs(84, -9, 5, 1.6); rock(66, -28, 5, 4, 2.4); rock(92, -30, 6, 4, 2.6);
  building(b, 80, 21, 13, 10, 4, .14, 'wood', { look: 'log', roof: 'gable' }); fence(80, 12, 14, .2); crate(76, 21); crate(77.1, 21.2); crate(76.4, 21, 1); logs(92, 9, 1.6, 5);
  // Frozen river and the low bridge
  barrier(103, -4, 12, .5); barrier(103, 4, 12, .5); rock(100, -22, 4, 4, 1.4); rock(107, 24, 4, 4, 1.5); rock(98, 15, 3, 3, 1.2);
  // Village street
  cabin(119, -14, 9, 8); cabin(119, 14, 9, 8); cabin(137, 21, 10, 8); cabin(155, 14, 9, 8); building(b, 145, -21, 14, 10, 3.6, .3, 'concrete', { roof: 'gable' }); cabin(165, -13, 8, 7);
  bag(127, 5, .7, 4); bag(129, -6, .7, 4); logs(137, 7, 5, 1.6); barrier(138, -6.5, 5, .6); barrier(150, 6.2, 5, .6); bag(153, -9, 5, .7); fence(128, 26, .2, 10); fence(146, 28, 8, .2); rock(131, -30, 5, 4, 2); ammo(b, 131.5, -11); ammo(b, 146, 10.2); ammo(b, 157, -20); crate(126, -20); crate(126, -21.1); crate(126, -20.5, 1); crate(141, 13); box(b, 143, 4.4, 0, 2, 2, 1.2, 'concrete', 'well');
  // Landing meadow
  rock(178, -12, 5, 3, 1.35); rock(186, -20, 2.4, 5, 1.3); logs(197, -13, 5, 1.6); logs(189, -31, 1.6, 5); logs(191, -19, 5, 1.6); logs(198.6, -22, 1.6, 5); rock(186.5, -27, 2.2, 4, 1.35); rock(205, -16, 3, 3, 1.3); rock(176, 14, 5, 4, 2.2); rock(196, 12, 4, 4, 1.4); logs(210, 6, 1.6, 5); rock(208, 27, 5, 5, 2.6); rock(172, -31, 4, 4, 2.2); fence(182, 25, 12, .2); ammo(b, 192.5, -15);
  for (const [x, z] of [[8, -14], [14, -25], [19, -31], [27, -28], [28, 24], [17, 28], [9, 20], [39, -30], [42, 28], [31, 33], [48, -24], [57, -29], [62, 18], [64, 31], [61, -18], [70, 33], [95, 27], [96, -10], [88, -35], [76, -34], [112, -30], [114, 32], [150, -34], [160, 30], [171, 24], [180, 33], [190, 21], [202, 34], [214, 18], [214, -34], [170, -22], [182, -36], [196, -37], [213, -10]]) pine(x, z);
  b.forEach((q, i) => { q.id = i; }); return b;
}

// ---- Meridian Site, a launch complex in the desert at midday ----------------------
function site() {
  const L = 230, H = 42, b = [], bag = (x, z, sx, sz) => box(b, x, z, 0, sx, sz, 1.15, 'bag'), hesco = (x, z, sx, sz, sy = 1.35) => box(b, x, z, 0, sx, sz, sy, 'earth', 'hesco'), barrier = (x, z, sx, sz) => box(b, x, z, 0, sx, sz, 1.1, 'concrete', 'barrier');
  const rock = (x, z, sx, sz, sy) => box(b, x, z, 0, sx, sz, sy, 'concrete', 'rock'), crate = (x, z, y = 0) => box(b, x, z, y, 1, 1, 1, 'wood', 'crate', { loose: true }), shut = (x, z, tint, sx = 12, sz = 2.5) => box(b, x, z, 0, sx, sz, 2.6, 'steel', 'container', { tint });
  box(b, L / 2, 0, -2, L + 60, H * 2, 2, 'earth', 'ground');
  for (const z of [-H, H]) box(b, L / 2, z, 0, L, 1, 1.9, 'earth', 'drift'); for (const x of [0, L]) box(b, x, 0, 0, 1, H * 2, 1.9, 'earth', 'drift');
  // Dry wash and the outer post
  rock(13, 0, 4, 10, 2.8); rock(20, -14, 6, 4, 2.3); rock(22, 14, 5, 4, 1.35); rock(29, -3, 3.4, 3, 1.3); rock(33, 9, 3, 4, 1.35); rock(30, -24, 5, 6, 2.6); rock(35, 27, 6, 5, 2.4);
  hesco(47, -7, 1.2, 6); hesco(47, 7, 1.2, 6); hesco(44, -18, 6, 1.2); bag(52, 0, .7, 4); building(b, 55, 16, 8, 7, 3, .25, 'concrete'); box(b, 57, -12, 0, 8, 2.5, 3, 'steel', 'tank'); crate(51, 9); crate(51.2, 10.1); ammo(b, 58, 9.4); barrier(62, -4, .6, 5); barrier(64, 6, .6, 5);
  // Outer wall, open at the gate and at both ends, and the two flak guns behind it
  wall(b, 'z', 78, -34, 34, 3, .4, 'concrete', [[-22, 5, 0, 3], [0, 11, 0, 3], [22, 5, 0, 3]], 'compound');
  box(b, 97, -28, 0, 4, 4, 2, 'steel', 'flak', { strike: 'a' }); box(b, 97, 28, 0, 4, 4, 2, 'steel', 'flak', { strike: 'b' }); for (const s of [-1, 1]) { hesco(92.6, s * 28, 1.2, 7); hesco(97, s * 23.4, 7, 1.2); }
  hesco(86, -8, 1.2, 5); hesco(86, 9, 1.2, 5); bag(93, 0, .7, 6); barrier(104, -9, .6, 5); barrier(104, 9, .6, 5); shut(88, 18, 0x9c8a66, 6); shut(106, -20, 0x7d7458, 2.5, 6); hesco(111, 5, 1.2, 4); hesco(111, -5, 1.2, 4); ammo(b, 88, -13); ammo(b, 113, -10); crate(100, 14); crate(101.1, 14.2); crate(100.4, 14, 1); rock(110, 33, 5, 4, 1.4);
  // The bunker: entrance hall, corridor with a room either side, control room
  const h = 4.2, W = (axis, at, from, to, doors) => wall(b, axis, at, from, to, h, .5, 'concrete', doors.map(([c, w]) => [c, w, 0, 2.7]));
  W('z', 120, -20, 20, [[0, 3]]); W('z', 184, -20, 20, [[10, 3]]); W('x', -20, 119.75, 184.25, []); W('x', 20, 119.75, 184.25, []); box(b, 152, 0, h, 65, 41, .4, 'concrete', 'slab');
  box(b, 120, 0, 0, .5, 3, 2.7, 'steel', 'blastdoor', { door: 'front' }); box(b, 184, 10, 0, .5, 3, 2.7, 'steel', 'blastdoor', { door: 'back' });
  W('z', 134, -20, 20, [[-11, 2.4], [0, 2.8], [11, 2.4]]); W('z', 160, -20, 20, [[-11, 2.4], [0, 2.8], [11, 2.4]]); W('x', -3, 134.25, 159.75, [[147, 2.4]]); W('x', 3, 134.25, 159.75, [[147, 2.4]]);
  barrier(126, -5, .6, 4); barrier(126, 6, .6, 4); box(b, 130, -15, 0, 2, 5, 1.3, 'steel', 'rack'); box(b, 129.5, 15, 0, 3, 3, 1.2, 'wood', 'sleepers'); ammo(b, 123, 12);
  for (const x of [139, 144, 151, 156]) box(b, x, -17.6, 0, 2, 3.6, 1.2, 'steel', 'bunk'); box(b, 147, -9.5, 0, 5, 1.2, 1, 'wood', 'bench'); box(b, 139, -8, 0, 1.2, 4, 2.1, 'steel', 'rack'); box(b, 155, -8, 0, 1.2, 4, 2.1, 'steel', 'rack');
  box(b, 142, 12.5, 0, 6, 3, 2, 'steel', 'genset'); box(b, 153, 13, 0, 6, 3, 2, 'steel', 'genset'); box(b, 147.5, 17.8, 0, 4, 2, 1.2, 'steel', 'rack'); barrier(140, -1.9, 2, .6); barrier(153, 1.9, 2, .6);
  box(b, 178.4, 0, 0, 1.3, 9, 1.15, 'steel', 'console'); box(b, 170, -7, 0, 1.3, 7, 1.15, 'steel', 'console'); box(b, 170, 7, 0, 1.3, 7, 1.15, 'steel', 'console'); for (const z of [-17, 17]) { box(b, 167, z, 0, 5, 1.6, 2.2, 'steel', 'rack'); box(b, 175, z, 0, 5, 1.6, 2.2, 'steel', 'rack'); } ammo(b, 181.6, -14); barrier(164, -3.6, .6, 3); barrier(164, 3.6, .6, 3);
  // The missile and the airstrip
  box(b, 199, -27, 0, 3, 3, 14, 'steel', 'missile', { target: true }); box(b, 194.6, -27, 0, 2, 3, 15, 'steel', 'gantry'); hesco(190, 3, 1.2, 5); hesco(191, 18, 1.2, 6); barrier(198, 8, .6, 5); shut(206, -10, 0x9c8a66); barrier(210, 4, 5, .6); hesco(203, 33, 6, 1.2); hesco(221, 26, 1.2, 6); box(b, 190, 33, 0, 4.8, 2.1, 1.9, 'steel', 'humvee'); crate(196, 14); crate(196.2, 15.1);
  b.forEach((q, i) => { q.id = i; }); return b;
}

export const OPS = {
  port: {
    id: 'port', name: 'Harbor Light', place: 'Port of Dravnik, 17:40', brief: 'Take the checkpoint, destroy the radar, and get your team to the quay.', length: 180, half: 40, build: port, sky: 'dusk', par: 210, view: { from: [35.5, 1.75, -1.6], to: [62, 2.6, 5.5], fires: [[146, .5, 47, 2.2, 2.2], [30, .8, -9.5, 2, .5]] },
    start: { x: 6, z: 0 }, loadout: ['m4', 'm249', 'm110', 'm17'], ride: 'helicopter', sight: 1,
    hello: ['Anvil', 'Ranger element, you are clear to move. Checkpoint first.'],
    groups: { gate: { until: 0, list: [[49, -6, 'ak12'], [49, 7, 'ak12'], [62, -3, 'pkp'], [59, 19, 'ak12']] }, yard: { until: 1, list: [[80, -9, 'ak12'], [82, 14, 'ak12'], [109, 2, 'pkp'], [107, 21, 'ak12'], [120, -5, 'ak12'], [127, 14, 'svd'], [95, -14, 'ak12']] } },
    steps: [
      { id: 'clear', kind: 'clear', group: 'gate', goal: 'Clear the checkpoint', at: { x: 52, y: 2, z: 0 }, lost: 'The checkpoint is still standing.' },
      { id: 'plant', kind: 'use', start: { x: 58, z: 3 }, at: { x: 115, y: 3.4, z: 10 }, r: 4.5, seconds: 4, goal: 'Plant a charge on the radar', prompt: 'plant the charge', lost: 'The radar is still running.', say: ['Cole', 'Checkpoint clear. Radar is through the container yard.'] },
      { id: 'defend', kind: 'hold', start: { x: 110, z: 10 }, at: { x: 115, y: 3.4, z: 10 }, seconds: 90, goal: 'Hold until the charge blows', warn: 'Get clear of the radar', lost: 'The charge was cut before it could blow.', say: ['Anvil', 'Good arm on the charge. Hold ninety seconds.'], effect: 'blast',
        waves: [{ t: 0, list: portWave(0), say: ['Reyes', 'Contact east! They want that radar back.'] }, { t: 28, list: portWave(1), say: ['Reyes', 'More of them, east gate. Machine gun!'] }, { t: 56, list: portWave(2), say: ['Reyes', 'Last push! Watch for a marksman.'] }] },
      { id: 'extract', kind: 'reach', ride: true, start: { x: 120.5, z: 12.5 }, at: { x: 160, y: 2, z: -26 }, r: 5, goal: 'Reach the landing zone', lost: 'The radar is down, but you missed the ride home.', say: ['Anvil', 'Radar is down. Birds inbound to the quay. Move!'] },
    ],
    won: ['Anvil', 'Wheels up. Outstanding work, Rangers.'], debrief: 'The radar is down and the strait is open.',
    endless: { start: { x: 113, z: 4 }, spawns: [[176, 12], [176, -4], [174, 28], [150, -30], [70, -34], [66, 20], [60, 6], [102, 38]] },
  },
  rail: {
    id: 'rail', name: 'Cold Iron', place: 'Vetka rail yard, 02:15', brief: 'Slip in under the rain, cut the power, rig the missile launcher, and drive out before it goes up.', length: 200, half: 35, build: rail, sky: 'night', par: 190, view: { from: [136, 1.9, -11], to: [158, 2.7, -2.6] },
    start: { x: 6, z: -24 }, loadout: ['m4s', 'm110', 'm249', 'm17'], ride: 'truck', sight: .5,
    hello: ['Anvil', 'They cannot see far in this rain. Keep it quiet as long as you can.'],
    groups: { post: { until: 0, list: [[43, -18.5, 'ak12'], [56, -21, 'ak12'], [47, -25, 'ak12']] }, yard: { until: 2, list: [[66, -9, 'ak12'], [80, -21, 'ak12'], [103, -20, 'ak12'], [92, -1, 'pkp'], [124, -1, 'ak12'], [114, 6.8, 'ak12'], [146, -2, 'pkp'], [147, 14, 'ak12'], [168, 0, 'ak12'], [170, 13, 'svd'], [90, -26, 'ak12'], [132, -9, 'ak12'], [156, -6, 'ak12']] } },
    steps: [
      { id: 'clear', kind: 'clear', group: 'post', goal: 'Clear the signal box', at: { x: 47, y: 3.6, z: -21 }, lost: 'The signal box still has eyes on the yard.' },
      { id: 'power', kind: 'use', start: { x: 58, z: -16 }, at: { x: 96, y: 2.4, z: -24 }, r: 3, seconds: 3, goal: 'Cut the power at the relay', prompt: 'cut the power', lost: 'The yard is still lit up.', say: ['Cole', 'Signal box is ours. Relay station is straight down the fence.'], effect: 'dark' },
      { id: 'rig', kind: 'use', start: { x: 104, z: -22 }, at: { x: 162, y: 4, z: 6 }, r: 7.5, seconds: 4, goal: 'Rig the launcher', prompt: 'rig the launcher', lost: 'The launcher is still in play.', say: ['Anvil', 'Yard is dark. Launcher is at the east end.'],
        waves: [{ t: 12, list: [[194, 4, 'ak12'], [194, -14, 'ak12'], [194, 20, 'pkp']], say: ['Cole', 'Flashlights at the east gate. They know the power did not cut itself.'] }] },
      { id: 'escape', kind: 'reach', start: { x: 152, z: 4 }, at: { x: 60, y: 2, z: 28 }, r: 4.5, limit: 75, goal: 'Get to the truck', lost: 'The charge went off before you were clear.', say: ['Cole', 'Seventy-five seconds on the fuse. Back to the truck, go!'],
        waves: [{ t: 0, list: [[194, 4, 'ak12'], [194, -8, 'ak12'], [120, 21, 'ak12'], [128, -1, 'ak12']] }, { t: 14, list: [[194, 20, 'ak12'], [104, 21, 'ak12'], [70, -1, 'pkp'], [84, 20, 'ak12']], say: ['Reyes', 'They are cutting us off! Push through!'] }] },
    ],
    won: ['Cole', 'Everybody in. Hit it.'], finale: 'blast', debrief: 'The launcher is scrap and the yard is dark.',
    endless: { start: { x: 154, z: 2 }, spawns: [[194, 4], [194, -14], [130, -30], [120, 21], [126, -1], [194, 30], [104, -16], [140, 30]] },
  },
  pass: {
    id: 'pass', name: 'Broken Wing', place: 'Orsk Pass, 07:05', brief: 'A Black Hawk is down in the mountains. Find the pilot, kill the armor on the road, and get him on the flight out.', length: 220, half: 40, build: pass, sky: 'dawn', par: 240, view: { from: [63, 1.7, -7.5], to: [82, 2.9, -20.5], fires: [[76.5, 1.6, -20.4, 5, 1.1]] },
    start: { x: 6, z: 0 }, loadout: ['m4', 'm110', 'at4', 'm17'], ride: 'helicopter', sight: .8, pilot: { name: 'Hale', x: 146, z: -22.5 },
    hello: ['Anvil', 'Black Hawk went down past the tree line. One pilot unaccounted for. There is a roadblock in your way.'],
    groups: { post: { until: 0, list: [[47, -5, 'ak12'], [47, 6, 'ak12'], [51, -14, 'ak12'], [60, 13, 'pkp'], [59, -4, 'ak12']] }, crash: { until: 1, list: [[76, -15, 'ak12'], [86, -16, 'ak12'], [72, -26, 'ak12'], [88, 14, 'svd']] }, village: { until: 2, list: [[111, -7, 'ak12'], [111, 8, 'ak12'], [128, 1, 'ak12'], [131, -7, 'pkp'], [138, 10, 'ak12'], [134, -19, 'ak12'], [154, -17, 'ak12'], [152, 8, 'svd'], [146, -11, 'ak12']] } },
    steps: [
      { id: 'clear', kind: 'clear', group: 'post', goal: 'Clear the roadblock', at: { x: 48, y: 2, z: 0 }, lost: 'The road to the crash site is still closed.' },
      { id: 'search', kind: 'use', start: { x: 61, z: -3 }, at: { x: 81, y: 3, z: -17 }, r: 3.6, seconds: 3, goal: 'Search the wreck', prompt: 'search the wreck', lost: 'Nobody reached the crash site.', say: ['Cole', 'Road is ours. Smoke up ahead, that is the crash.'] },
      { id: 'village', kind: 'clear', group: 'village', start: { x: 91, z: -5 }, goal: 'Clear the village', at: { x: 133, y: 3, z: 0 }, lost: 'Captain Hale is still in their hands.', say: ['Anvil', 'Empty seat means Captain Hale is alive. Those tracks lead over the bridge to the village.'] },
      { id: 'free', kind: 'use', start: { x: 129, z: -12 }, at: { x: 146, y: 1.6, z: -22 }, r: 2.6, seconds: 2.5, goal: 'Free Captain Hale from the schoolhouse', prompt: 'cut him loose', lost: 'Captain Hale is still in their hands.', say: ['Reyes', 'Street is clear. They were guarding the schoolhouse.'], effect: 'free' },
      { id: 'armor', kind: 'destroy', start: { x: 148, z: -12 }, goal: 'Destroy the BTR with the AT4', lost: 'The BTR still owns the road.', vehicle: { z: 0, marks: [231, 186, 168, 180, 162] }, say: ['Hale', 'Engine on the road, that is a BTR! Tell me somebody brought an AT4.'],
        waves: [{ t: 25, list: [[214, 8, 'ak12'], [200, 22, 'ak12']] }] },
      { id: 'move', kind: 'reach', start: { x: 160, z: -7 }, at: { x: 194, y: 2, z: -24 }, r: 6, escort: true, goal: 'Get Hale to the landing zone', away: 'Wait for Hale', lost: 'You lost Captain Hale on the way out.', say: ['Anvil', 'Good kill. Bird can set down in the meadow to the east. Bring him in.'],
        waves: [{ t: 2, list: [[212, 12, 'ak12'], [200, 4, 'ak12']] }] },
      { id: 'hold', kind: 'hold', start: { x: 192, z: -24 }, at: { x: 194, y: 2, z: -24 }, r: 14, seconds: 60, ride: true, goal: 'Hold the landing zone', away: 'Get back to the landing zone', lost: 'The bird had to turn back.', say: ['Anvil', 'Bird is one minute out. Hold that meadow.'],
        waves: [{ t: 5, list: [[214, 14, 'ak12'], [208, 20, 'ak12'], [214, 0, 'ak12']], say: ['Reyes', 'Coming out of the trees!'] }, { t: 24, list: [[166, -4, 'ak12'], [168, 20, 'pkp'], [166, 6, 'ak12'], [214, 22, 'ak12']], say: ['Hale', 'More on the road, from the village!'] }, { t: 42, list: [[214, 4, 'ak12'], [214, 16, 'pkp'], [184, 30, 'svd'], [170, -4, 'ak12']], say: ['Cole', 'I can hear the bird. Keep them off it!'] }] },
    ],
    won: ['Hale', 'All aboard. I owe every one of you a drink.'], debrief: 'Captain Hale is on his way home.',
    endless: { start: { x: 146, z: -10 }, spawns: [[214, 8], [214, -7], [200, 30], [110, 0], [100, -30], [98, 30], [172, 32], [168, -36]], armor: { z: 0, marks: [231, 178, 160, 172, 154] } },
  },
  site: {
    id: 'site', name: 'Zero Hour', place: 'Meridian Site, 13:20', brief: 'The last missile is fueled. Mark the flak guns for the jets, breach the launch bunker, and stop the countdown.', length: 230, half: 42, build: site, sky: 'noon', par: 250, view: { from: [84, 1.75, -4], to: [122, 4.4, 3], fires: [] },
    start: { x: 6, z: 0 }, loadout: ['m4', 'm1014', 'm110', 'm17'], ride: 'helicopter', sight: 1, launch: true, indoor: true,
    hello: ['Anvil', 'Meridian Site is about to launch, and those flak guns are keeping our jets out. Outer post first.'],
    groups: { wall: { until: 0, list: [[50, -7, 'ak12'], [50, 7, 'ak12'], [55, 0, 'pkp'], [61, 16, 'ak12'], [45, -21, 'ak12'], [63, -14, 'ak12']] }, guns: { until: 3, list: [[89, -7, 'ak12'], [89, 9, 'ak12'], [96, 1, 'pkp'], [101, -30, 'ak12'], [101, 30, 'ak12'], [107, 9, 'ak12'], [112, -14, 'svd']] }, bunker: { from: 4, until: 4, list: [[129, -9, 'ak12'], [129, 8, 'ak12'], [137, -12, 'ak12'], [150, -13, 'ak12'], [157, 9, 'ak12'], [157.5, 0, 'ak12'], [166, -10, 'ak12'], [167, 11, 'ak12'], [181, 3, 'ak12']] } },
    steps: [
      { id: 'clear', kind: 'clear', group: 'wall', goal: 'Clear the outer post', at: { x: 52, y: 2, z: 0 }, lost: 'The flak guns still own the sky.' },
      { id: 'north', kind: 'paint', mark: 'a', start: { x: 66, z: -10 }, spot: { x: 75.5, z: -21 }, at: { x: 97, y: 1.8, z: -28 }, seconds: 2.5, goal: 'Mark the north flak gun', prompt: 'mark the gun', lost: 'The flak guns still own the sky.', say: ['Anvil', 'Jets are on station. Put a laser on each gun and they will do the rest.'], effect: 'strike', waves: [{ t: 5, list: [[120, -30, 'drone'], [124, 30, 'drone']], say: ['Reyes', 'Drones! Listen for the whine, they dive.'] }] },
      { id: 'south', kind: 'paint', mark: 'b', start: { x: 74, z: -15 }, spot: { x: 75.5, z: 21 }, at: { x: 97, y: 1.8, z: 28 }, seconds: 2.5, goal: 'Mark the south flak gun', prompt: 'mark the gun', lost: 'One flak gun is still firing.', say: ['Anvil', 'Good mark. Heads down. South gun is next.'], effect: 'strike' },
      { id: 'breach', kind: 'use', mark: 'front', start: { x: 74, z: 14 }, at: { x: 119, y: 2, z: 0 }, r: 3, seconds: 2.5, goal: 'Breach the bunker door', prompt: 'set the breaching charge', lost: 'The bunker was never opened.', say: ['Cole', 'Sky is ours. Charge on that door and stand well back.'], effect: 'breach', waves: [{ t: 3, list: [[150, -28, 'drone'], [150, 28, 'drone'], [116, 24, 'ak12']] }] },
      { id: 'abort', kind: 'use', start: { x: 113, z: 2 }, at: { x: 176.6, y: 1.7, z: 0 }, r: 2.6, seconds: 3, limit: 150, goal: 'Abort the launch from the control room', prompt: 'abort the launch', lost: 'The missile is away.', say: ['Anvil', 'They have started the countdown. Two and a half minutes. Control room is at the far end.'] },
      { id: 'upload', kind: 'hold', mark: 'back', start: { x: 174, z: 0 }, at: { x: 172, y: 2.4, z: 0 }, r: 13, seconds: 50, goal: 'Hold the control room while the codes wipe', away: 'Get back to the control room', lost: 'They took the control room back.', say: ['Hale', 'Hale here, back in the air. Countdown is stopped. Hold that room while we wipe their codes.'], effect: 'open',
        waves: [{ t: 2, list: [[114, -9, 'ak12'], [114, 9, 'ak12'], [108, 0, 'ak12']], say: ['Reyes', 'Footsteps, coming back through the hall!'] }, { t: 17, list: [[114, -9, 'ak12'], [114, 9, 'pkp'], [108, 1, 'ak12'], [106, 12, 'ak12']], say: ['Cole', 'More of them. Watch the side doors.'] }, { t: 32, list: [[114, -9, 'ak12'], [114, 9, 'ak12'], [108, 0, 'pkp']] }] },
      { id: 'exit', kind: 'reach', ride: true, start: { x: 180, z: 10 }, at: { x: 206, y: 2, z: 24 }, r: 5, goal: 'Reach the airstrip', lost: 'The site is finished, but you missed the ride home.', say: ['Hale', 'Back door is open. I am setting down on the strip. The jets are lining up on that missile, so do not linger.'],
        waves: [{ t: 1, list: [[226, -20, 'drone'], [226, 0, 'drone'], [226, 34, 'drone'], [222, 4, 'ak12'], [224, 32, 'ak12']], say: ['Cole', 'Drones over the strip!'] }, { t: 11, list: [[226, -30, 'drone'], [226, 36, 'drone'], [222, -14, 'ak12']] }] },
    ],
    won: ['Hale', 'That is everyone. Take a last look at Meridian Site, Rangers.'], finale: 'blast', debrief: 'Meridian Site is gone, and the last missile with it. The war ends here.',
    endless: { start: { x: 105, z: 0 }, spawns: [[222, 0], [222, 30], [222, -34], [30, -34], [30, 34], [66, 0], [142, -34], [142, 34]], drones: true },
  },
};
