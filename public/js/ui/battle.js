import { face, figure } from './faces.js';
import { S, $, $$, esc, plain, money, plural, ic, bar, sfx, ask, wait, calm } from './kit.js';
const { Engine, Cartel, Ladder } = window;
const INTENT = { shoot: 'Aiming at', heavy: 'Heavy shot at', cover: 'Taking cover', stunned: 'Pinned down' };

/** Choose who rides with you. Resolves to a list of ids, or null to back off. */
export async function pickSquad({ title, text, power, foe, count, enemies, backLabel = 'Not now', backNote = '' }) {
  const g = S.game, pool = Cartel.getAvailableFighters(g).sort((a, b) => b.lvl - a.lvl), max = Cartel.maxSquad(g);
  const chosen = new Set(pool.filter((s) => s.role === 'enforcer').concat(pool.filter((s) => s.role !== 'enforcer')).slice(0, max).map((s) => s.id));
  const odds = () => Cartel.estimate(g, power, [...chosen], foe, count);
  const html = () => `${text ? `<p>${plain(text)}</p>` : ''}<div class="odds"><span>${foe === 'police' ? ic('police') : ''}${esc(foe ? Cartel.foeName(foe) : 'Unknown crew')}<small>${enemies} expected</small></span><b class="o-${odds().toLowerCase()}">${odds()}</b><span>${plural(chosen.size + 1, 'person')}<small>${Ladder.ARMS[g.cartel.arms].name}</small></span></div>
    <div class="squad">${pool.map((s) => `<button data-pick="${s.id}" aria-pressed="${chosen.has(s.id)}" class="r-${s.role}">${face(s)}<b>${ic(s.role)}${esc(plain(s.name).split(' ')[0])}</b><small>${Cartel.ROLES[s.role].name} ${s.lvl}</small></button>`).join('') || '<p class="note">Nobody is free to come. Hire people under Cartel, or go alone.</p>'}</div>${pool.length ? `<p class="note">You can bring ${max}. ${foe === 'police' ? 'Beating the police works, and costs you federal heat.' : ''}</p>` : ''}`;
  const go = await ask({ title: plain(title), body: html(), cls: 'wide', buttons: [{ label: 'Fight', value: true, cls: 'primary danger' }, { label: backLabel, note: backNote, value: false }],
    wire: (m) => { $('.sheet-body', m).onclick = (e) => { const b = e.target.closest('[data-pick]'); if (!b) return; const id = b.dataset.pick; if (chosen.has(id)) chosen.delete(id); else if (chosen.size < max) chosen.add(id); sfx('Click'); $('.sheet-body', m).innerHTML = html(); const again = $(`[data-pick="${CSS.escape(id)}"]`, m); if (again) again.focus(); }; } });
  return go ? [...chosen] : null;
}

/** Runs the fight that sits on game.battle. Resolves with Engine.endBattle's result. */
export function playBattle() {
  const g = S.game, b = g.battle, sc = S.scene, o = $('#overlay');
  const all = [...b.us, ...b.them], hp = {}, down = {}; let shown = null, target = null, active = null, locked = false, auto = false, raf = 0, over = false, line = b.defend ? `Hold ${b.name}.` : b.kind === 'attack' ? `Take ${b.name}.` : 'Pick a target. The labels show who they are aiming at.';
  all.forEach((u) => { hp[u.id] = u.hp; down[u.id] = u.down; });
  if (sc) { sc.setView('battle', { cut: true, kind: b.foe === 'police' ? 'police' : 'crew' }); sc.setInsets(0, 0, 0, 0); }
  const colour = b.foe === 'police' ? 0x16233f : b.foe && Cartel.CARTELS[b.foe] ? Cartel.CARTELS[b.foe].color : 0x5a1f22;
  const stage = () => sc && sc.setBattle(all.map((u) => ({ ...u, down: down[u.id], face: u.side === 'us' && u.id !== 'you' ? figure(u) : null })), colour);
  stage(); document.body.classList.add('fighting');
  o.className = `on battle ${sc ? '' : 'flat'}`;
  o.innerHTML = `<div class="tags"></div><div class="btop"><b>${plain(b.name)}</b><span id="round"></span></div><div class="bline" role="status" aria-live="polite"></div><div class="bbar"><div class="crewbar"></div><div class="moves"></div></div>`;
  const foes = () => b.them.filter((u) => !down[u.id]), mates = () => b.us.filter((u) => !down[u.id]);
  const nm = (id) => { const u = all.find((x) => x.id === id); return u ? (u.id === 'you' ? 'You' : plain(u.name).split(' ')[0]) : ''; };
  const sel = () => { if (!active || down[active] || b.us.find((u) => u.id === active).acted) active = (b.us.find((u) => !down[u.id] && !u.acted) || {}).id || null; if (!target || down[target]) target = (foes().sort((x, y) => hp[x.id] - hp[y.id])[0] || {}).id || null; };

  function draw() {
    sel();
    $('#round').textContent = `Round ${b.round}`; $('.bline', o).textContent = line;
    $('.tags', o).innerHTML = all.map((u) => { const them = u.side === 'them', I = them && !locked && u.intent; return `<button class="tag-u ${u.side} ${down[u.id] ? 'down' : ''} ${target === u.id ? 'target' : ''} ${active === u.id && !locked ? 'active' : ''}" data-u="${u.id}" ${down[u.id] ? 'tabindex="-1"' : ''} aria-label="${nm(u.id)}, ${hp[u.id]} health${I ? `, ${INTENT[u.intent.type]} ${u.intent.target ? nm(u.intent.target) : ''}` : ''}">${I ? `<span class="intent i-${u.intent.type}">${ic(u.intent.type)}${u.intent.target ? nm(u.intent.target) : ''}</span>` : ''}<span class="n">${u.side === 'us' && u.role !== 'boss' ? ic(u.role) : ''}${nm(u.id)}${u.cover ? ic('cover') : ''}</span>${bar(hp[u.id], u.max, them ? 'foe' : 'hp')}</button>`; }).join('');
    $('.crewbar', o).innerHTML = b.us.map((u) => `<button data-pickunit="${u.id}" class="chip-u r-${u.role} ${down[u.id] ? 'down' : ''} ${u.acted ? 'acted' : ''}" aria-pressed="${active === u.id}" ${down[u.id] || u.acted ? 'disabled' : ''}>${u.id === 'you' ? ic(u.role) : face(u, 'sm')}<b>${nm(u.id)}</b>${bar(hp[u.id], u.max, 'hp')}</button>`).join('');
    const on = $('.crewbar [aria-pressed=true]', o); if (on) on.scrollIntoView({ inline: 'center', block: 'nearest' });
    const u = b.us.find((x) => x.id === active), T = b.them.find((x) => x.id === target);
    if (!u || !T) { $('.moves', o).innerHTML = '<span class="note">Their move.</span>'; return; }
    const sp = Cartel.specialOf(u), pv = Cartel.preview(b, u.id, 'attack', T.id), ps = Cartel.preview(b, u.id, 'special', T.id), off = locked ? 'disabled' : '';
    const sn = u.cd ? `Ready in ${plural(u.cd, 'round')}` : ps && ps.lo ? `${ps.lo} to ${ps.hi} damage` : ps && ps.cost ? `${Math.round(ps.chance * 100)}% for ${money(ps.cost)}` : { rally: 'All hit 35% harder', patch: 'Heals the worst hurt' }[sp.id];
    $('.moves', o).innerHTML = `<button class="btn primary" data-move="attack" ${off}><kbd>1</kbd>Shoot ${nm(T.id)}<small>${pv.lo} to ${pv.hi}, ${Math.round(pv.chance * 100)}% to hit</small></button><button class="btn" data-move="special" ${u.cd ? 'disabled' : off} title="${esc(sp.text)}"><kbd>2</kbd>${sp.name}<small>${sn}</small></button><button class="btn" data-move="cover" ${off}><kbd>3</kbd>Cover<small>Half damage until your turn</small></button><span class="side"><button class="btn sm" data-move="auto" aria-pressed="${auto}"><kbd>A</kbd>Auto</button><button class="btn sm ghost" data-move="run" ${off}>Retreat</button></span>`;
  }
  function follow() { // keep name tags over heads
    if (over) return;
    $$('.tag-u', o).forEach((el) => {
      const id = el.dataset.u, u = all.find((x) => x.id === id), l = u.side === 'us' ? b.us : b.them, i = l.indexOf(u); let p = sc && sc.project(id);
      if (!p) p = { x: innerWidth * ((i + 1) / (l.length + 1)), y: innerHeight * (u.side === 'us' ? 0.55 : 0.28) };
      el.style.transform = `translate(${Math.max(46, Math.min(innerWidth - 46, p.x))}px, ${p.y - (innerWidth < 900 && u.side === 'them' && i % 2 ? 44 : 0)}px)`;
    });
    raf = requestAnimationFrame(follow);
  }
  function float(id, text, cls) {
    const u = all.find((x) => x.id === id), p = (sc && sc.project(id)) || { x: innerWidth / 2, y: innerHeight * (u.side === 'us' ? 0.5 : 0.3) }, d = document.createElement('div');
    d.className = `dmg ${cls}`; d.textContent = text; d.style.left = `${p.x}px`; d.style.top = `${p.y - 14}px`; o.append(d); setTimeout(() => d.remove(), 900);
  }
  const verb = { shoot: 'shoots', heavy: 'unloads on', suppress: 'pins down', ram: 'rams', patch: 'patches up' };
  async function replay(log) {
    for (const e of log) {
      if (e.kind === 'turn') { line = 'Their turn.'; draw(); await wait(calm ? 150 : auto ? 260 : 480); continue; }
      const h = e.hits[0], who = nm(e.from);
      line = e.kind === 'cover' ? `${who} ${who === 'You' ? 'take' : 'takes'} cover.` : e.kind === 'stunned' ? `${who} can't move.` : e.kind === 'rally' ? 'You rally the crew.' : e.kind === 'firebomb' ? `${who} throws a firebomb.` : e.kind === 'buyoff' ? (h.bought ? `${nm(h.target)} takes ${money(h.cost)} and walks.` : `${nm(h.target)} won't take the money.`) : `${who} ${who === 'You' ? verb[e.kind].replace(/s( |$)/, '$1') : verb[e.kind]} ${h.target === 'you' ? 'you' : nm(h.target)}${h.miss ? ' and misses' : ''}${h.down ? (h.target === 'you' ? '. You are down' : '. Down') : ''}.`;
      if (['shoot', 'heavy', 'suppress', 'ram', 'firebomb'].includes(e.kind)) { sfx('Gunshot'); if (e.kind === 'heavy') setTimeout(() => sfx('Gunshot'), 90); }
      if (sc) sc.battleFx(e.from, e.kind, e.hits);
      await wait(calm ? 40 : 170);
      e.hits.forEach((x) => { if (x.heal) { hp[x.target] += x.heal; float(x.target, `+${x.heal}`, 'heal'); } else if (x.bought) { down[x.target] = true; hp[x.target] = 0; } else if (x.miss) float(x.target, x.refused ? 'No' : 'Miss', 'miss'); else { hp[x.target] = Math.max(0, hp[x.target] - x.dmg); float(x.target, `${x.dmg}${x.crit ? '!' : ''}`, x.crit ? 'crit' : ''); if (x.down) down[x.target] = true; } });
      stage(); draw(); await wait(calm ? 200 : auto ? 260 : 520);
    }
  }
  return new Promise((resolve) => {
    async function finish(retreat) {
      over = true; cancelAnimationFrame(raf); removeEventListener('keydown', keys); const r = Engine.endBattle(g, retreat);
      sfx(r.won ? 'LevelUp' : 'Error'); await wait(calm ? 100 : 700); o.className = ''; o.innerHTML = ''; o.onclick = null; document.body.classList.remove('fighting'); resolve(r);
    }
    async function move(kind, tgt) {
      if (locked || over || !active) return; const u = b.us.find((x) => x.id === active); let t = tgt || target;
      if (kind === 'special' && Cartel.specialOf(u).id === 'patch' && !tgt) t = null;
      const r = Engine.battleAct(g, active, kind, t);
      if (!r.success) { line = r.message; sfx('Error'); draw(); if (auto) { Engine.battleAct(g, active, 'attack', target); } return; }
      locked = true; draw(); await replay(r.log); locked = false;
      if (b.over) { line = b.over === 'won' ? 'It is over. You won.' : 'You are down.'; draw(); return finish(false); }
      line = b.us.every((x) => !x.acted) ? 'Your turn. Check who they are aiming at.' : ''; draw(); if (auto) step();
    }
    function step() { if (!auto || locked || over) return; sel(); const u = b.us.find((x) => x.id === active); if (!u) return; const [m, t] = Cartel.suggest(b, u); if (t && b.them.some((x) => x.id === t)) target = t; move(m, t); }
    async function run() { if (locked) return; const y = await ask({ title: 'Pull everyone out?', body: `<p>${b.defend ? `You lose ${plain(b.name)}.` : b.kind === 'convoy' ? 'You lose the load.' : 'You leave with what you came with.'}</p>`, buttons: [{ label: 'Pull out', value: true, cls: 'danger' }, { label: 'Keep fighting', value: false }], dismiss: false }); if (y) finish(true); }
    o.onclick = (e) => {
      const t = e.target.closest('[data-u]'), m = e.target.closest('[data-move]'), p = e.target.closest('[data-pickunit]');
      if (t && !locked) { const u = all.find((x) => x.id === t.dataset.u); if (u.side === 'them') target = u.id; else if (!u.acted) active = u.id; sfx('Click'); draw(); }
      else if (p && !locked) { active = p.dataset.pickunit; draw(); }
      else if (m) { const k = m.dataset.move; if (k === 'auto') { auto = !auto; draw(); step(); } else if (k === 'run') run(); else move(k); }
    };
    function keys(e) { if ($('#modal').className === 'on') return; const k = e.key.toLowerCase(); if (k === '1') move('attack'); else if (k === '2') move('special'); else if (k === '3') move('cover'); else if (k === 'a') { auto = !auto; draw(); step(); } else if (k === 'arrowright' || k === 'arrowleft') { const f = foes(), i = f.findIndex((x) => x.id === target); target = f[(i + (k === 'arrowright' ? 1 : f.length - 1)) % f.length].id; draw(); } else return; e.preventDefault(); }
    addEventListener('keydown', keys); draw(); follow(); if (b.over) finish(false); // reloaded after the last shot
  });
}

/** What the fight changed. */
export function battleReport(r) {
  const c = r.consequences || {};
  return ask({ title: r.won ? (r.captured ? `${r.captured} is yours` : r.defend ? `${plain(r.name)} held` : 'You won') : r.retreat ? 'You pulled out' : 'You lost', cls: r.won ? 'win' : 'loss',
    body: `${r.narrative ? `<p>${plain(r.narrative)}</p>` : ''}<ul class="lines">${r.lines.map((l) => `<li class="${l.good ? 'good' : 'bad'}">${plain(l.text)}</li>`).join('')}${changes(c)}${r.won ? `<li class="good">+${r.xp} XP, +${r.rep} rep</li>` : ''}</ul>` });
}
export const changes = (c) => [c.cashChange && [`${c.cashChange > 0 ? '+' : ''}${money(c.cashChange)}`, c.cashChange > 0], c.healthChange && [`${c.healthChange > 0 ? '+' : ''}${c.healthChange} health`, c.healthChange > 0], c.heatChange && [`${c.heatChange > 0 ? '+' : ''}${c.heatChange} heat`, c.heatChange < 0], ...(c.itemsGained || []).map((x) => [`Gained ${typeof x === 'string' ? x : x.name || x.drug}`, true]), ...(c.itemsLost || []).map((x) => [`Lost ${typeof x === 'string' ? x : `${x.qty || x.quantity || x.amount || ''} ${x.drug || x.name || ''}`}`, false])].filter(Boolean).map(([t, good]) => `<li class="${good ? 'good' : 'bad'}">${plain(t)}</li>`).join('');

/** The getaway. Resolves with { escaped, hits }. */
export async function playChase(setup) {
  const o = $('#overlay'); document.body.classList.add('fighting'); o.className = 'on chase';
  o.innerHTML = `<div class="ctop"><div class="cbar"><i></i></div><span class="hits"></span><span class="mph"></span></div><div class="count" aria-live="assertive"></div><div class="near" aria-hidden="true"></div><button class="steer l" aria-label="Steer left">${ic('left')}</button><button class="steer r" aria-label="Steer right">${ic('right')}</button><p class="how">Arrow keys, swipe or tap a side to change lanes</p>`;
  const sc = S.scene; let sx = null;
  const keys = (e) => { if (['ArrowLeft', 'a', 'A'].includes(e.key)) sc.steer(-1); else if (['ArrowRight', 'd', 'D'].includes(e.key)) sc.steer(1); else return; e.preventDefault(); };
  o.onpointerdown = (e) => { const b = e.target.closest('.steer'); sx = e.clientX; if (b) { sc.steer(b.classList.contains('l') ? -1 : 1); sx = null; } };
  o.onpointerup = (e) => { if (sx === null) return; const d = e.clientX - sx; sc.steer(Math.abs(d) > 24 ? Math.sign(d) : e.clientX < innerWidth / 2 ? -1 : 1); sx = null; };
  addEventListener('keydown', keys); sfx('Siren'); const siren = setInterval(() => sfx('Siren'), 4200);
  const r = await sc.startChase(setup, (e) => {
    if (e.type === 'hit') { sfx('Error'); navigator.vibrate && navigator.vibrate(120); }
    else if (e.type === 'near') { const n = $('.near', o); n.textContent = 'Close'; n.classList.remove('go'); void n.offsetWidth; n.classList.add('go'); }
    else { $('.cbar i', o).style.width = `${e.progress * 100}%`; const h = '<i></i>'.repeat(e.hitsAllowed + 1 - Math.min(e.hits, e.hitsAllowed + 1)); if ($('.hits', o).dataset.n !== String(e.hits)) { $('.hits', o).innerHTML = h; $('.hits', o).dataset.n = e.hits; } $('.mph', o).textContent = `${e.mph} mph`; $('.count', o).textContent = e.count > 0 ? e.count : ''; o.classList.toggle('rolling', e.t > 2.5); }
  });
  clearInterval(siren); removeEventListener('keydown', keys); o.className = ''; o.innerHTML = ''; o.onpointerdown = o.onpointerup = null; document.body.classList.remove('fighting');
  return r;
}
