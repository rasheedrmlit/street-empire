// Career rules: the season, prize heats, training, sponsors and the ranking. No drawing in here, so it can be tested.
import { rng } from './noise.js';
export const SKILLS = [
  { id: 'power', name: 'Power', line: 'Turns score more' }, { id: 'balance', name: 'Balance', line: 'Harder to knock off' }, { id: 'paddle', name: 'Paddling', line: 'Catch waves sooner' }, { id: 'speed', name: 'Speed', line: 'Faster down the line' }, { id: 'air', name: 'Airs', line: 'Higher off the lip' }
];
export const TIERS = [null,
  { name: 'Local', fans: 0, prize: 1500, fee: 0, points: 100, fame: 1800, level: 2.1 }, { name: 'Regional', fans: 3000, prize: 5000, fee: 150, points: 260, fame: 5200, level: 3.5 }, { name: 'Qualifier', fans: 12000, prize: 14000, fee: 500, points: 620, fame: 14000, level: 4.6 },
  { name: 'World Tour', fans: 40000, prize: 60000, fee: 1500, points: 1500, fame: 42000, level: 5.8 }, { name: 'Big Wave Invitational', fans: 80000, prize: 120000, fee: 3000, points: 2400, fame: 90000, level: 5.6 }];
const E = (id, name, spot, tier, weather, time, only) => ({ id, name, spot, tier, weather, time, only });
export const STOPS = [
  [E('queens', 'Queens Reef Open', 'waikiki', 1, 'clear', 'morning'), E('firstpoint', 'First Point Classic', 'malibu', 2, 'clear', 'golden')],
  [E('pierside', 'Pierside Club Day', 'malibu', 1, 'glass', 'morning'), E('rainbow', 'Rainbow Bay Shootout', 'snapper', 2, 'trade', 'noon')],
  [E('pointday', 'Point Day Open', 'malibu', 1, 'clear', 'noon'), E('logjam', 'Sunset Longboard Jam', 'waikiki', 1, 'trade', 'sunset', 'log'), E('lagoon', 'Lagoon Qualifier', 'malibu', 3, 'overcast', 'morning')],
  [E('kirra', 'Gold Coast Club Cup', 'snapper', 1, 'clear', 'morning'), E('goldie', 'Gold Coast Pro-Am', 'snapper', 2, 'trade', 'golden'), E('goldtour', 'Gold Coast Tour Stop', 'snapper', 4, 'clear', 'morning')],
  [E('golden', 'Golden Hour Games', 'malibu', 1, 'clear', 'golden'), E('trials', 'North Shore Trials', 'pipeline', 3, 'trade', 'morning')],
  [E('canoes', 'Outrigger Shield', 'waikiki', 1, 'overcast', 'noon'), E('squall', 'Squall Line Series', 'snapper', 2, 'storm', 'noon'), E('halfmoon', 'Half Moon Invitational', 'mavericks', 5, 'glass', 'dawn')],
  [E('dawnpatrol', 'Dawn Patrol Cup', 'malibu', 1, 'glass', 'dawn'), E('outer', 'Outer Reef Qualifier', 'pipeline', 3, 'clear', 'golden'), E('canyon', 'Canyon Challenge', 'nazare', 5, 'overcast', 'morning')],
  [E('closer', 'Season Closer', 'snapper', 1, 'trade', 'sunset'), E('regionals', 'Regional Finals', 'malibu', 2, 'clear', 'golden'), E('crown', 'Pipeline Crown', 'pipeline', 4, 'clear', 'morning')]
];
export const ROUNDS = ['Quarterfinal', 'Semifinal', 'Final'], WAVES = 3;
export const PRICES = { fish: 600, log: 900, gun: 2600 };
/** goal: what the sponsor wants to see before the deal runs out. */
export const SPONSORS = [
  { id: 'brackish', name: 'Brackish Wax', what: 'Surf wax', cat: 'life', fans: 0, sign: 250, per: 120, weeks: 3, goal: ['wave', 4], bonus: 400 },
  { id: 'lowtide', name: 'Lowtide Coffee', what: 'Beach cafés', cat: 'life', fans: 2500, sign: 700, per: 350, weeks: 3, goal: ['round', 2], bonus: 900 },
  { id: 'palisade', name: 'Palisade Boards', what: 'Board shaper', cat: 'board', fans: 2000, sign: 500, per: 250, weeks: 4, goal: ['turn', 12], bonus: 1200, perk: ['speed', 1] },
  { id: 'northlight', name: 'Northlight Wetsuits', what: 'Wetsuits', cat: 'suit', fans: 5000, sign: 1500, per: 700, weeks: 4, goal: ['podium', 1], bonus: 2500, perk: ['balance', 1] },
  { id: 'fathom', name: 'Fathom Optics', what: 'Sunglasses', cat: 'life', fans: 14000, sign: 4000, per: 1800, weeks: 4, goal: ['wave', 7], bonus: 6000 },
  { id: 'halden', name: 'Halden Surfboards', what: 'Performance boards', cat: 'board', fans: 18000, sign: 6000, per: 2500, weeks: 4, goal: ['air', 3], bonus: 9000, perk: ['air', 2] },
  { id: 'coldwater', name: 'Coldwater Works', what: 'Technical suits', cat: 'suit', fans: 35000, sign: 14000, per: 5000, weeks: 4, goal: ['tube', 6], bonus: 18000, perk: ['balance', 2] },
  { id: 'cormorant', name: 'Cormorant Watches', what: 'Dive watches', cat: 'life', fans: 60000, sign: 40000, per: 12000, weeks: 5, goal: ['win', 1], bonus: 60000 },
  { id: 'meridian', name: 'Meridian Guns', what: 'Big wave boards', cat: 'board', fans: 75000, sign: 35000, per: 11000, weeks: 5, goal: ['wave', 8.5], bonus: 45000, perk: ['speed', 2] }
];
export const SLOTS = { board: 'Boards', suit: 'Wetsuit', life: 'Lifestyle' };
export const goalText = ([k, n]) => ({ wave: `Score ${n} or better on a wave`, round: `Get through ${n} heats`, turn: `Land ${n} scoring turns`, podium: `Finish an event in the top three`, air: `Land ${n} airs`, tube: `Spend ${n} seconds in the barrel`, win: 'Win an event' })[k];
const RIVALS = ['Kai Nakoa', 'Jonah Pereira', 'Léa Marchetti', 'Sione Fale', 'Tomás Vidal', 'Freya Lund', 'Dane Okafor', 'Yuki Tanabe', 'Bruna Salgado', 'Cal Whitlock', 'Inés Aranda'];
const TURNS = new Set(['Cutback', 'Snap', 'Roundhouse cutback', 'Off the lip', 'Carve', 'Bottom turn']), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const money = (n) => '$' + Math.round(n).toLocaleString('en-US'), fansText = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? Math.round(n / 1000) + 'k' : Math.round(n).toLocaleString('en-US')), nth = (n) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');

export function newCareer(surfer, seed = Date.now() % 1e9) {
  const c = { v: 1, seed, surfer: surfer.id, season: 1, stop: 0, cash: 500, fans: 400, xp: 0, level: 1, sp: 1, skills: {}, boards: ['short'], board: 'short', deals: [], passed: [], points: 0, wins: 0, titles: 0, best: 0, log: [], event: null, rivals: null };
  for (const s of SKILLS) c.skills[s.id] = 2 + (surfer[s.id] > 1.05 ? 1 : 0); const r = roll(c); c.rivals = RIVALS.map((name) => ({ name, skill: 0.15 + 0.8 * r(), points: 0 })); return c;
}
/** Random numbers come from the save, so reloading does not reroll a heat. */
function roll(c) { const r = rng((c.seed = (c.seed * 1103515245 + 12345) % 2147483648)); r(); return r; }
export const xpFor = (l) => 90 + 45 * l;
export const perk = (c, id) => c.deals.reduce((a, d) => { const s = SPONSORS.find((x) => x.id === d.id); return a + (s.perk && s.perk[0] === id ? s.perk[1] : 0); }, 0);
export const skill = (c, id) => Math.min(12, c.skills[id] + perk(c, id));
/** Skills turn into the same numbers the free-surf characters use. Five is an all-round club surfer. */
export function tuned(c, surfer, board) { const k = (id, w) => 1 + (skill(c, id) - 5) * w; return [{ ...surfer, power: surfer.power * k('power', 0.035), balance: surfer.balance * k('balance', 0.05), paddle: surfer.paddle * k('paddle', 0.03) }, { ...board, speed: board.speed * k('speed', 0.012), air: board.air * k('air', 0.05) }]; }
export const coachCost = (c, id) => Math.round((180 * 1.6 ** (c.skills[id] - 1)) / 10) * 10;
export function train(c, id, how) { if (c.skills[id] >= 10) return false; if (how === 'point') { if (c.sp < 1) return false; c.sp--; } else { const p = coachCost(c, id); if (c.cash < p) return false; c.cash -= p; } c.skills[id]++; return true; }
export function buy(c, id) { const p = PRICES[id]; if (!p || c.boards.includes(id) || c.cash < p) return false; c.cash -= p; c.boards.push(id); c.board = id; return true; }
export const stops = (c) => STOPS[c.stop] || [];
/** Empty when you may enter, otherwise the reason you may not. */
export function barred(c, e) { const t = TIERS[e.tier]; if (c.fans < t.fans) return `Needs ${fansText(t.fans)} followers`; if (e.only && !c.boards.includes(e.only)) return 'Longboards only'; if (e.tier === 5 && !c.boards.includes('gun')) return 'Needs a big wave gun'; if (c.cash < t.fee) return `Entry is ${money(t.fee)}`; return ''; }
export function enter(c, e) { if (barred(c, e)) return false; c.cash -= TIERS[e.tier].fee; c.event = { id: e.id, round: 0, waves: [], field: null, stats: { air: 0, tube: 0, turn: 0, wave: 0, round: 0 } }; if (e.only) c.board = e.only; draw(c); return true; }
export const eventOf = (c) => c.event && STOPS.flat().find((e) => e.id === c.event.id);
function draw(c) { const r = roll(c), e = eventOf(c), t = TIERS[e.tier], pool = [...c.rivals], f = []; for (let i = 0; i < 3; i++) f.push(pool.splice(Math.floor(r() * pool.length), 1)[0]); const lift = 0.35 * c.event.round + 0.25 * Math.min(4, c.season - 1); c.event.waves = []; c.event.field = f.map((q) => ({ name: q.name, waves: Array.from({ length: WAVES }, () => { const g = (r() + r() + r()) / 1.5 - 1; return Math.round(clamp(t.level + lift + (q.skill - 0.5) * 1.6 + g * 2.1, 0.3, 9.9) * 10) / 10; }) })); }
const two = (w) => [...w].sort((a, b) => b - a).slice(0, 2).reduce((a, b) => a + b, 0);
/** The heat as it stands: rivals only show the waves they have ridden so far. */
export function board(c, me = 'You') { const n = c.event.waves.length; return [{ name: me, me: true, waves: c.event.waves }, ...c.event.field.map((q) => ({ name: q.name, waves: q.waves.slice(0, n) }))].map((q) => ({ ...q, total: two(q.waves) })).sort((a, b) => b.total - a.total || (a.me ? -1 : 1)); }
/** What the next wave has to score to move into a qualifying place. 0 when already there, null when out of reach. */
export function needed(c) { const b = board(c), last = c.event.round === 2 ? 1 : 2, line = b.filter((q) => !q.me)[last - 1].total, w = [...c.event.waves].sort((a, d) => d - a), have = b.find((q) => q.me).total; if (have > line || !c.event.waves.length) return 0; const need = line - (w[0] || 0) + 0.1; return need > 10 ? null : Math.max(0.1, need); }
/** Record a wave. stats: { counts: {name: n}, tube: seconds }. Returns what the heat did once the last wave is in. */
export function wave(c, score, stats = { counts: {}, tube: 0 }) {
  const v = c.event, s = v.stats; v.waves.push(Math.round(score * 10) / 10); s.wave = Math.max(s.wave, score); s.tube += stats.tube || 0; for (const [n, k] of Object.entries(stats.counts || {})) { if (/air/i.test(n)) s.air += k; if (TURNS.has(n)) s.turn += k; }
  c.best = Math.max(c.best, v.waves.at(-1)); const up = gain(c, 8 + score * 9); if (score >= 7) c.fans += Math.round((score - 6) * 60 * eventOf(c).tier ** 2); if (v.waves.length < WAVES) return { more: true, up }; const b = board(c), place = b.findIndex((q) => q.me) + 1, through = v.round < 2 && place <= 2; if (through || v.round === 2) s.round++;
  if (through) { v.round++; draw(c); return { through, place, table: b, up }; } return { ...finish(c, v.round === 2 ? place : v.round === 1 ? place + 2 : place + 4, up), heat: place, table: b };
}
export function gain(c, xp) { c.xp += xp; let up = 0; while (c.xp >= xpFor(c.level)) { c.xp -= xpFor(c.level); c.level++; c.sp++; up++; } return up; }
const SHARE = [1, 0.55, 0.32, 0.22, 0.1, 0.08, 0.05, 0.05];
function finish(c, place, up) {
  const e = eventOf(c), t = TIERS[e.tier], s = c.event.stats, k = SHARE[place - 1] ?? 0.04, prize = Math.round(t.prize * k / 10) * 10, fans = Math.round(t.fame * k * (0.85 + s.wave * 0.04)), points = Math.round(t.points * k); c.cash += prize; c.fans += fans; c.points += points; if (place === 1) c.wins++; up += gain(c, 30 + 70 * k + 25 * e.tier);
  c.log.unshift({ s: c.season, name: e.name, place }); c.log.length = Math.min(c.log.length, 12); const paid = settle(c, { ...s, podium: place <= 3 ? 1 : 0, win: place === 1 ? 1 : 0 }, true); c.event = null; return { over: true, place, prize, fans, points, up, paid, event: e, season: advance(c) };
}
/** Sponsors pay, count progress toward their goal, and leave or renew when the deal ends. */
function settle(c, got, surfed) {
  const out = []; c.deals = c.deals.filter((d) => { const s = SPONSORS.find((x) => x.id === d.id), [k, n] = s.goal; if (surfed) { c.cash += d.per; out.push({ name: s.name, text: 'Event fee', cash: d.per }); } d.got = k === 'wave' ? Math.max(d.got, got.wave || 0) : d.got + (got[k] || 0); if (d.got >= n && !d.paid) { d.paid = true; c.cash += d.bonus; out.push({ name: s.name, text: 'Goal bonus', cash: d.bonus }); } d.left--; if (d.left > 0) return true; out.push({ name: s.name, text: d.paid ? 'Deal complete. A better one is on the table' : 'Deal ended. Goal missed', cash: 0 }); if (d.paid) (c.renew ||= {})[s.id] = Math.min(3, ((c.renew[s.id] || 1) * 1.4)); else c.passed.push(s.id); return false; }); return out;
}
/** Everyone else surfs too, then the calendar moves on. Returns season results when it was the last stop. */
function advance(c) {
  const r = roll(c); for (const q of c.rivals) { const tier = clamp(Math.round(q.skill * 3.4 + r() * 1.2 + 0.3 * (c.season - 1)), 1, 4), p = Math.floor(8 * r() ** (0.6 + q.skill)); q.points += Math.round(TIERS[tier].points * SHARE[p] * 0.42); }
  c.stop++; if (c.stop < STOPS.length) return null; const table = ranking(c), rank = table.findIndex((q) => q.me) + 1, prize = rank === 1 ? 50000 : rank <= 3 ? 15000 : 0, done = { season: c.season, rank, prize, table: table.slice(0, 5) }; c.cash += prize; if (rank === 1) { c.titles++; c.fans = Math.round(c.fans * 1.3 + 5000); } c.season++; c.stop = 0; c.points = 0; c.passed = []; for (const q of c.rivals) { q.points = 0; q.skill = clamp(q.skill + (r() - 0.4) * 0.2, 0.1, 1.1); } return done;
}
export function rest(c) { c.sp++; const up = gain(c, 40), paid = settle(c, {}, false); return { up, paid, season: advance(c) }; }
export const ranking = (c, me = 'You') => [{ name: me, me: true, points: c.points }, ...c.rivals.map((q) => ({ name: q.name, points: q.points }))].sort((a, b) => b.points - a.points || (a.me ? 1 : -1));
export const terms = (c, s) => { const k = (c.renew && c.renew[s.id]) || 1, f = (x) => Math.round(x * k / 10) * 10; return { sign: f(s.sign), per: f(s.per), bonus: f(s.bonus) }; };
export const offers = (c) => SPONSORS.filter((s) => c.fans >= s.fans && !c.deals.some((d) => d.id === s.id) && !c.passed.includes(s.id));
/** One deal per category: signing in a taken one replaces the old deal, and its goal bonus is lost. */
export function sign(c, id) { const s = offers(c).find((x) => x.id === id); if (!s) return false; const t = terms(c, s); c.deals = c.deals.filter((d) => SPONSORS.find((x) => x.id === d.id).cat !== s.cat); c.deals.push({ id, left: s.weeks, got: 0, paid: false, per: t.per, bonus: t.bonus }); c.cash += t.sign; return true; }
export const decal = (c) => { const d = c.deals.find((q) => SPONSORS.find((x) => x.id === q.id).cat === 'board'); return d ? SPONSORS.find((x) => x.id === d.id).name.split(' ')[0].toUpperCase() : null; };
