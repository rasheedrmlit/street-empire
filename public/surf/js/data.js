// Everything you can choose: surfers, boards, breaks, weather and time of day.
export const SURFERS = [
  { id: 'koa', name: 'Koa Makana', from: 'Oahu', age: 28, goofy: false, line: 'Power surfer. Drives hard off the bottom.', power: 1.12, balance: 1, paddle: 1.05 },
  { id: 'maya', name: 'Maya Lindqvist', from: 'Gold Coast', age: 25, goofy: true, line: 'Quick feet, tight turns, loves the lip.', power: 1.04, balance: 1.08, paddle: 1 },
  { id: 'tunde', name: 'Tunde Bakare', from: 'Lagos', age: 24, goofy: false, line: 'Long reach and big airs.', power: 1.08, balance: 0.98, paddle: 1.08 },
  { id: 'rin', name: 'Rin Asahara', from: 'Chiba', age: 26, goofy: false, line: 'Low, calm and hard to knock over.', power: 0.98, balance: 1.18, paddle: 1 },
  { id: 'walt', name: 'Walt Brennan', from: 'Santa Cruz', age: 61, goofy: true, line: 'Forty years of heavy water. Reads it early.', power: 1, balance: 1.12, paddle: 1.12 }
];

// length and width in metres; best is the face height range the board likes
export const BOARDS = [
  { id: 'short', name: 'Shortboard', size: "6'0\"", big: false, len: 1.83, wide: 0.478, thick: 0.06, nose: 0.62, tail: 0.74, rocker: 0.13, fins: 3, turn: 3.5, speed: 1.04, hold: 1, paddle: 0.86, air: 1.15, best: [1.4, 5], line: 'Loose and fast. Turns and airs.', paint: ['#f5f3ea', '#e4572e', '#0f4c5c'], art: 'tip' },
  { id: 'fish', name: 'Fish', size: "5'6\"", big: false, len: 1.7, wide: 0.535, thick: 0.063, nose: 0.86, tail: 0.92, swallow: 0.17, rocker: 0.07, fins: 2, turn: 3.1, speed: 1.1, hold: 0.88, paddle: 0.95, air: 1, best: [0.8, 2.8], line: 'Skates over soft sections.', paint: ['#f2c14e', '#f6f1df', '#1f6f78'], art: 'split' },
  { id: 'log', name: 'Longboard', size: "9'6\"", big: true, len: 2.9, wide: 0.585, thick: 0.078, nose: 1, tail: 0.74, rocker: 0.11, fins: 1, turn: 1.75, speed: 0.94, hold: 0.86, paddle: 1.3, air: 0.4, best: [0.7, 2.6], line: 'Catches everything. Walk to the nose.', paint: ['#efe3c4', '#8c2f39', '#f6f1df'], art: 'classic', nose10: true },
  { id: 'gun', name: 'Big wave gun', size: "10'2\"", big: true, len: 3.1, wide: 0.52, thick: 0.085, nose: 0.44, tail: 0.4, rocker: 0.2, fins: 4, turn: 1.9, speed: 1.2, hold: 1.4, paddle: 1.25, air: 0.3, best: [5, 20], line: 'Built to hold a line down a giant.', paint: ['#d7263d', '#f5f3ea', '#1b1b1e'], art: 'bands' }
];

// h face height (m), peel along-the-line speed (m/s), dir +1 breaks toward +x. hollow 0 soft to 1 square tube
export const SPOTS = [
  { id: 'waikiki', name: 'Waikiki', where: 'Oahu, Hawaii', big: false, h: 1.5, peel: 5.4, hollow: 0.05, dir: 1, len: 34, deep: [0.004, 0.105, 0.15], shallow: [0.06, 0.5, 0.5], land: 'city', line: 'Long, gentle rollers. Best place to learn.', sets: 'Waist to chest high' },
  { id: 'malibu', name: 'Malibu', where: 'California', big: false, h: 1.9, peel: 6.4, hollow: 0.3, dir: -1, len: 34, deep: [0.008, 0.07, 0.085], shallow: [0.09, 0.38, 0.33], land: 'pier', line: 'A clean point break that peels for ever.', sets: 'Head high' },
  { id: 'snapper', name: 'Snapper Rocks', where: 'Gold Coast', big: false, h: 2.4, peel: 7.6, hollow: 0.72, dir: -1, len: 34, deep: [0.004, 0.115, 0.14], shallow: [0.07, 0.56, 0.5], land: 'point', line: 'Fast, sandy and hollow in patches.', sets: 'Overhead' },
  { id: 'pipeline', name: 'Pipeline', where: 'North Shore, Oahu', big: true, h: 4.4, peel: 9.2, hollow: 1, dir: 1, len: 26, deep: [0.003, 0.085, 0.14], shallow: [0.05, 0.52, 0.52], land: 'palms', line: 'The tube. Shallow, square, unforgiving.', sets: 'Double overhead' },
  { id: 'mavericks', name: 'Mavericks', where: 'Half Moon Bay, California', big: true, h: 9, peel: 12.5, hollow: 0.6, dir: -1, len: 26, deep: [0.007, 0.045, 0.055], shallow: [0.07, 0.27, 0.25], land: 'cliffs', line: 'Cold, dark and very heavy.', sets: 'Thirty foot faces' },
  { id: 'nazare', name: 'Nazaré', where: 'Portugal', big: true, h: 16, peel: 16, hollow: 0.35, dir: 1, len: 26, deep: [0.006, 0.055, 0.075], shallow: [0.08, 0.33, 0.32], land: 'fort', line: 'The biggest waves anyone rides.', sets: 'Fifty foot faces' }
];

// cover 0..1 cloud, haze per metre, sun multiplier, wind m/s (+ blows offshore, holding the face up), rain 0..1
export const WEATHER = [
  { id: 'clear', name: 'Clear', cover: 0.12, haze: 0.00016, sun: 1, wind: 4, chop: 0.35, rain: 0, grey: 0 },
  { id: 'trade', name: 'Trade wind clouds', cover: 0.46, haze: 0.00022, sun: 0.95, wind: 8, chop: 0.6, rain: 0, grey: 0.05, drift: 1 },
  { id: 'glass', name: 'Misty glass', cover: 0.3, haze: 0.0016, sun: 0.7, wind: 0.5, chop: 0.08, rain: 0, grey: 0.25 },
  { id: 'overcast', name: 'Overcast', cover: 0.86, haze: 0.0006, sun: 0.22, wind: 5, chop: 0.6, rain: 0, grey: 0.85 },
  { id: 'rain', name: 'Passing rain', cover: 0.8, haze: 0.0014, sun: 0.3, wind: -5, chop: 1, rain: 0.6, grey: 0.7, drift: 1 },
  { id: 'storm', name: 'Storm', cover: 1, haze: 0.0022, sun: 0.1, wind: -13, chop: 1.7, rain: 1, grey: 1, bolts: 1 }
];
export const TIMES = [
  { id: 'dawn', name: 'Dawn', el: 5, az: 38 }, { id: 'morning', name: 'Morning', el: 30, az: 48 }, { id: 'noon', name: 'Midday', el: 62, az: 30 }, { id: 'golden', name: 'Golden hour', el: 13, az: 40 }, { id: 'sunset', name: 'Sunset', el: 3.2, az: 30 }
];
export const feet = (m) => Math.round(m * 3.281);
