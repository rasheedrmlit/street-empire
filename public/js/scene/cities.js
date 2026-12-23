// What makes each skyline itself. Heights in metres.
const C = (tall, density, styles, palette, extra) => ({ tall, density, styles, palette, tree: 'leaf', lamp: 0xffb066, terrain: null, signs: [], ...extra });

// Facade styles: 0 brick, 1 concrete, 2 glass curtain wall, 3 deco piers, 4 stucco
export const CITIES = {
  'Miami': C(150, 0.55, [4, 4, 2, 1], [0xf0d9c4, 0xf2c4b0, 0xbfe0dc, 0xf5efe2, 0xe9b7b0], { tree: 'palm', terrain: 'ocean', landmark: 'deco', signs: ['OCEAN DRIVE', 'CAFECITO', 'HOTEL', 'MOJITOS', 'BOTANICA'] }),
  'New York': C(290, 1, [0, 0, 3, 1, 2], [0x8a4a38, 0x9c6a52, 0xb7a48c, 0x6d5548, 0xa89a88], { landmark: 'empire', taxis: 0.45, tanks: true, steam: true, signs: ['PIZZA', '24 HR DELI', 'LIQUORS', 'LOANS', 'RAMEN', 'JAZZ'] }),
  'Los Angeles': C(210, 0.45, [4, 4, 1, 2], [0xe6d3b8, 0xd9b99a, 0xcfc6b8, 0xe8dcc8, 0xc49a7a], { tree: 'palm', terrain: 'hills', landmark: 'crown', signs: ['TACOS', 'MOTEL', 'TATTOO', 'DONUTS', 'SMOKE SHOP'] }),
  'Chicago': C(300, 0.95, [0, 1, 3, 2, 2], [0x7a4334, 0x8d8378, 0x5b5a5c, 0xa3917c, 0x4a4e55], { landmark: 'bundle', tanks: true, steam: true, signs: ['BLUES', 'HOT DOGS', 'TAVERN', 'PAWN', 'LIQUORS'] }),
  'Houston': C(230, 0.6, [2, 2, 1, 4], [0x9aa4ad, 0xc9b8a0, 0x7f8a94, 0xb9a48c], { landmark: 'steps', signs: ['BBQ', 'ICE HOUSE', 'TIRES', 'BOOTS', 'CASH ADVANCE'] }),
  'Detroit': C(170, 0.5, [0, 0, 3, 1], [0x74402f, 0x8b6249, 0x9b8b76, 0x5e4a40], { landmark: 'rencen', steam: true, dim: 0.65, signs: ['CONEY ISLAND', 'BAR', 'AUTO PARTS', 'CASINO', 'MOTOWN'] }),
  'Atlanta': C(230, 0.55, [1, 2, 0, 4], [0xb08a70, 0xc4b6a4, 0x86929c, 0x9a5b45], { landmark: 'lattice', signs: ['WINGS', 'STUDIO A', 'LOUNGE', 'PEACHES', 'CHECKS CASHED'] }),
  'Philadelphia': C(250, 0.75, [0, 0, 0, 3, 2], [0x8c4634, 0x9a5a44, 0x7b4436, 0xb09a80], { landmark: 'cityhall', signs: ['STEAKS', 'WIT OR WITHOUT', 'TAPROOM', 'BAIL BONDS', 'ROW HOUSE'] }),
  'Las Vegas': C(180, 0.5, [4, 2, 1, 2], [0xcdb48e, 0xb99c74, 0xd8c6a6, 0x8c98a4], { tree: 'palm', terrain: 'desert', landmark: 'strip', neon: 2.2, signs: ['CASINO', 'WEDDINGS', 'BUFFET', 'LOOSE SLOTS', 'SHOWTIME', 'POKER', 'JACKPOT'] }),
  'Seattle': C(240, 0.65, [1, 2, 0, 2], [0x8b949a, 0x7a5144, 0x9fa8a6, 0x66727a], { terrain: 'snowcaps', landmark: 'needle', lamp: 0xffdcb0, signs: ['COFFEE', 'RECORDS', 'OYSTERS', 'PIKE ST', 'HOTEL'] }),
  'Denver': C(190, 0.55, [0, 1, 2, 4], [0x93523c, 0xb09c84, 0x8e989f, 0xc2ad90], { terrain: 'snowcaps', landmark: 'register', signs: ['DISPENSARY', 'BREWERY', 'GREEN CROSS', 'DINER', 'VINYL'] }),
  'Phoenix': C(120, 0.4, [4, 4, 1, 2], [0xd9b48c, 0xc8926a, 0xe3cba8, 0xb98260], { tree: 'palm', terrain: 'desert', landmark: 'mesa', signs: ['MOTOR LODGE', 'TACOS', 'ICE COLD', 'PAWN', 'GUNS & AMMO'] })
};

export function rng(seed) {
  let a = 0;
  for (let i = 0; i < seed.length; i++) a = (Math.imul(a, 31) + seed.charCodeAt(i)) | 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
