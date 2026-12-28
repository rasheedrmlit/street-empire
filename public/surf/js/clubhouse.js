// The career screens: tour, skills, sponsors, boards and ranking. Draws from the save, sends choices back through act().
import { BOARDS, SPOTS, SURFERS, WEATHER, TIMES, feet } from './data.js';
import { boardSVG } from './boards.js';
import * as C from './career.js';

export const CLUB = [['tour', 'Tour'], ['skills', 'Skills'], ['deals', 'Sponsors'], ['quiver', 'Boards'], ['rank', 'Ranking']];
const by = (l, id) => l.find((x) => x.id === id), el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const btn = (text, on, cls = '') => { const b = el('button', 'mini ' + cls, text); b.type = 'button'; if (on) b.onclick = on; else b.disabled = true; return b; };
const row = (title, line, side, on, pressed) => { const e = el(on ? 'button' : 'div', 'pick' + (on ? '' : ' flat')); if (on) { e.type = 'button'; e.onclick = on; } if (pressed !== undefined) e.setAttribute('aria-pressed', String(pressed)); e.append(el('b', '', title), el('span', '', line)); if (side) { const s = el('em'); s.append(side); e.append(s); } return e; };
const pips = (n, extra) => { const p = el('i', 'pips'); p.setAttribute('aria-hidden', 'true'); for (let i = 0; i < 10; i++) p.append(el('s', i < n ? 'on' : i < n + extra ? 'plus' : '')); return p; };

export function purse(c) { const rank = C.ranking(c).findIndex((q) => q.me) + 1, d = el('dl', 'purse'); for (const [k, v] of [['Level', c.level], ['Money', C.money(c.cash)], ['Followers', C.fansText(c.fans)], ['Rank', C.ranking(c).some((q) => q.points) ? C.nth(rank) : 'None yet']]) { const w = el('div'); w.append(el('dt', '', k), el('dd', '', String(v))); d.append(w); } return d; }
/** Fill the panel for one tab. pickd is the event the player has highlighted. */
export function club(tab, c, picked, act) {
  const out = [], h = (s) => out.push(el('h2', '', s));
  if (tab === 'tour') {
    const ev = C.eventOf(c); h(ev ? 'Your event' : `Season ${c.season}, stop ${c.stop + 1} of ${C.STOPS.length}`);
    for (const e of ev ? [ev] : C.stops(c)) { const t = C.TIERS[e.tier], s = by(SPOTS, e.spot), why = ev ? '' : C.barred(c, e), side = el('span', 'side'); side.append(el('b', '', C.money(t.prize)), el('small', '', why || (ev ? C.ROUNDS[c.event.round] : t.fee ? `Entry ${C.money(t.fee)}` : 'Free entry')));
      const r = row(e.name, `${t.name}. ${s.name}, ${feet(s.h)} ft, ${by(WEATHER, e.weather).name.toLowerCase()}, ${by(TIMES, e.time).name.toLowerCase()}.${e.only ? ' Longboards only.' : ''}`, side, () => act('event', e.id), picked === e.id); r.id = 'ev-' + e.id; if (why) r.classList.add('shut'); out.push(r); }
    if (ev && c.event.waves.length) { h(`${C.ROUNDS[c.event.round]} so far`); C.board(c).forEach((q, i) => out.push(row(`${i + 1}. ${q.name}`, q.waves.map((w) => w.toFixed(1)).join('  '), q.total.toFixed(1)))); }
    if (c.log.length) { h('Results'); c.log.slice(0, 5).forEach((l) => out.push(row(l.name, `Season ${l.s}`, C.nth(l.place)))); }
  }
  if (tab === 'skills') {
    h(c.sp ? `${c.sp} skill point${c.sp > 1 ? 's' : ''} to spend` : `Level ${c.level}: ${Math.round(C.xpFor(c.level) - c.xp)} experience to the next point`);
    for (const s of C.SKILLS) { const n = c.skills[s.id], x = C.perk(c, s.id), g = el('span', 'acts'), cost = C.coachCost(c, s.id); if (n >= 10) g.append(el('b', '', 'Full')); else { const a = btn('Use point', c.sp ? () => act('point', s.id) : null, c.sp ? 'main' : ''), b = btn(`Coach ${C.money(cost)}`, c.cash >= cost ? () => act('coach', s.id) : null); a.id = 'pt-' + s.id; b.id = 'co-' + s.id; a.setAttribute('aria-label', `Use a point on ${s.name}`); b.setAttribute('aria-label', `Pay a coach ${C.money(cost)} for ${s.name}`); g.append(a, b); } const r = row(`${s.name} ${n}${x ? ` + ${x}` : ''}`, s.line, g); r.append(pips(n, x)); out.push(r); }
  }
  if (tab === 'deals') {
    const deals = c.deals.map((d) => [d, by(C.SPONSORS, d.id)]), off = C.offers(c); if (deals.length) h('Your sponsors');
    for (const [d, s] of deals) { const n = s.goal[1], g = Math.min(n, d.got); out.push(row(s.name, `${C.goalText(s.goal)} (${d.paid ? 'done' : `${Number(g.toFixed(1))} of ${n}`}) for ${C.money(d.bonus)}. ${d.left} stop${d.left > 1 ? 's' : ''} left.`, `${C.money(d.per)} an event`)); }
    h(off.length ? 'Offers' : 'No new offers. Win events to grow your following');
    for (const s of off) { const t = C.terms(c, s), old = deals.find(([, q]) => q.cat === s.cat), side = el('span', 'acts'), b = btn(`Sign, ${C.money(t.sign)}`, () => act('sign', s.id), 'main'); b.id = 'sg-' + s.id; side.append(b); out.push(row(s.name, `${s.what}. ${C.money(t.per)} per event for ${s.weeks} stops. ${C.goalText(s.goal)} for ${C.money(t.bonus)} more.${s.perk ? ` ${by(C.SKILLS, s.perk[0]).name} +${s.perk[1]}.` : ''}${old ? ` Replaces ${old[1].name}.` : ''}`, side)); }
    const next = C.SPONSORS.filter((s) => c.fans < s.fans).sort((a, b) => a.fans - b.fans)[0]; if (next) { h('Watching you'); const r = row(next.name, `${next.what}. Wants to see ${C.fansText(next.fans)} followers.`); r.classList.add('shut'); out.push(r); }
  }
  if (tab === 'quiver') for (const b of BOARDS) { const own = c.boards.includes(b.id), p = C.PRICES[b.id]; const r = own ? row(`${b.name} ${b.size}`, b.line, '', () => act('board', b.id), c.board === b.id) : row(`${b.name} ${b.size}`, b.line, ''), side = el('em'); if (own) side.innerHTML = boardSVG(b); else { const q = btn(`Buy, ${C.money(p)}`, c.cash >= p ? () => act('buy', b.id) : null, c.cash >= p ? 'main' : ''); q.id = 'by-' + b.id; side.append(q); } r.append(side); r.id = 'bd-' + b.id; out.push(r); }
  if (tab === 'rank') { h(`Season ${c.season} points`); const me = by(SURFERS, c.surfer).name; C.ranking(c, me).forEach((q, i) => { const r = row(`${i + 1}. ${q.name}`, '', String(q.points)); r.classList.add('line'); if (q.me) r.classList.add('me'); out.push(r); }); h('Career'); out.push(row('Best wave', `${c.wins} event win${c.wins === 1 ? '' : 's'}, ${c.titles} season title${c.titles === 1 ? '' : 's'}`, c.best.toFixed(1))); const b = btn('Start a new career', () => act('retire')); b.id = 'retire'; out.push(b); }
  return out;
}
