// Every weapon and round. Calibres, magazines, weights and velocities follow published figures;
// damage, reload, hip and fov are game tuning. G7 coefficients for the Russian and pistol rounds are approximate.
const ROUNDS = {
  m855a1: { name: '5.56 M855A1', kg: .00402, diameter: .0057, bc: .151, mps: 905, powder: .0017 },
  m118lr: { name: '7.62 M118LR', kg: .01134, diameter: .00782, bc: .243, mps: 780, powder: .00285 },
  m1152: { name: '9 mm M1152', kg: .00745, diameter: .00902, bc: .07, mps: 402, powder: .0004 },
  n10: { name: '5.45 7N10', kg: .00362, diameter: .0056, bc: .168, mps: 880, powder: .00145 },
  lps: { name: '7.62x54R LPS', kg: .0096, diameter: .00792, bc: .19, mps: 825, powder: .0031 },
  buck: { name: '12 ga 00 buckshot', kg: .00349, diameter: .0084, bc: .022, mps: 403, powder: .0003 },
  heat: { name: '84 mm HEAT', kg: 1.8, diameter: .084, bc: .37, mps: 290, powder: 0, boom: { power: 190, radius: 8, armor: 40 } },
  uor6: { name: '30 mm 3UOR6', kg: .39, diameter: .03, bc: .62, mps: 960, powder: .12, boom: { power: 48, radius: 7, armor: 0 } },
  n1: { name: '7.62x54R 7N1', kg: .0098, diameter: .00792, bc: .2, mps: 830, powder: .0031 },
};
export const WEAPONS = {
  m4: { name: 'M4A1', round: ROUNDS.m855a1, kg: 3.4, rpm: 800, auto: true, mag: 30, reserve: 210, moa: 3, damage: 36, reload: 2.3, hip: 2.2, fov: 52, zero: 100 },
  m4s: { name: 'M4A1 SD', round: ROUNDS.m855a1, kg: 3.9, rpm: 800, auto: true, mag: 30, reserve: 210, moa: 3, damage: 36, reload: 2.3, hip: 2.2, fov: 52, zero: 100, quiet: true },
  m249: { name: 'M249', round: ROUNDS.m855a1, kg: 10, rpm: 800, auto: true, mag: 200, reserve: 400, moa: 5, damage: 36, reload: 5.5, hip: 4, fov: 58, zero: 100 },
  m110: { name: 'M110A1', round: ROUNDS.m118lr, kg: 5, rpm: 300, auto: false, mag: 20, reserve: 80, moa: 1, damage: 75, reload: 2.8, hip: 5, fov: 14, zero: 200, scope: true },
  m17: { name: 'M17', round: ROUNDS.m1152, kg: 1, rpm: 420, auto: false, mag: 17, reserve: 68, moa: 5, damage: 34, reload: 1.6, hip: 1.8, fov: 62, zero: 25, pistol: true },
  m1014: { name: 'M1014', round: ROUNDS.buck, pellets: 9, cone: 1.5, kg: 3.8, rpm: 200, auto: false, mag: 7, reserve: 42, moa: 6, damage: 19, reload: 3.1, hip: 1.6, fov: 58, zero: 25 },
  at4: { name: 'AT4', round: ROUNDS.heat, kg: 6.7, rpm: 60, auto: false, mag: 1, reserve: 3, moa: 6, damage: 200, reload: 3.2, hip: 3.5, fov: 42, zero: 100, recoilless: true },
  cannon: { id: 'cannon', name: '30 mm 2A72', round: ROUNDS.uor6, kg: 84, rpm: 330, auto: true, mag: 300, reserve: 9999, moa: 4, damage: 60, reload: 9 },
  ak12: { name: 'AK-12', round: ROUNDS.n10, kg: 3.9, rpm: 700, auto: true, mag: 30, reserve: 9999, moa: 3, damage: 18, reload: 2.8 },
  pkp: { name: 'PKP', round: ROUNDS.lps, kg: 10.5, rpm: 700, auto: true, mag: 100, reserve: 9999, moa: 4, damage: 22, reload: 7 },
  svd: { name: 'SVD', round: ROUNDS.n1, kg: 4.6, rpm: 120, auto: false, mag: 10, reserve: 9999, moa: 1.5, damage: 45, reload: 3 },
};
// focus: how many enemies may fire accurately at the player at once. frags: seconds between enemy grenades.
/** damage and error scale enemy fire; focus is how many aim well at once; frags is seconds between their grenades; crew scales the size of reinforcements; rockets is how many it takes to stop a BTR. */
export const DIFFICULTY = {
  recruit: { name: 'Recruit', damage: .36, error: 1.9, focus: 1, frags: 30, crew: .7, rockets: 2 },
  regular: { name: 'Regular', damage: .55, error: 1.45, focus: 2, frags: 20, crew: 1, rockets: 2 },
  veteran: { name: 'Veteran', damage: .82, error: 1.05, focus: 3, frags: 12, crew: 1, rockets: 3 },
};
