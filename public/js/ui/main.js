import { S, $, $$, esc, plain, money, short, plural, ic, btn, bar, sfx, toast, ask, wait, calm, modalOpen } from './kit.js';
import { TABS, quote, maxQty, tick } from './tabs.js';
import { face } from './faces.js';
import { pickSquad, playBattle, battleReport, playChase, changes } from './battle.js';
const { Core, Engine, Cartel, Ladder, Combat, Economy, World, NPCs, Story, Phone, Progression } = window;
const TIME = ['Morning', 'Afternoon', 'Night'], app = $('#app');

// ---- Scene ------------------------------------------------------------------

const place = (g) => { const l = Engine.here(g); return l ? { club: 'club', strip: 'club', docks: 'docks', trap: 'house', safehouse: 'house' }[l.type] || 'street' : 'street'; };
function syncScene(opts = {}) {
  const sc = S.scene, g = S.game; if (!sc || !g || S.screen !== 'game') return;
  sc.setCity(g.world.currentCity); sc.setAir(TIME[g.world.period], Engine.getWeather(g)); sc.setHeat((g.heat.cities[g.world.currentCity] || 0) >= 60 || g.heat.federal >= 80);
  insets(); if (!opts.keep) sc.setView(place(g), opts);
}
function insets() {
  if (!S.scene) return; const p = $('.panel'); if (!p) return S.scene.setInsets(0, 0, 0, 0);
  const r = p.getBoundingClientRect(); if (innerWidth > 900) S.scene.setInsets(0, 0, innerWidth - r.left, 0); else S.scene.setInsets(0, 60, 0, innerHeight - r.top);
}
addEventListener('resize', () => insets());

// ---- Title ------------------------------------------------------------------

function title() {
  S.screen = 'title'; S.game = null; const saved = Engine.loadGame(), hs = Core.loadHighScores();
  document.body.className = 'title';
  app.innerHTML = `<section class="hero"><h1>Street<br>Empire</h1><p>Start on a corner. Finish with the country.</p><div class="hero-acts">${saved ? btn(`Continue<small>${esc(saved.cartel.name)}, day ${saved.world.day}, ${short(Core.calculateNetWorth(saved))}</small>`, 'continue', {}, { cls: 'primary big' }) : ''}${btn('New game', 'new', {}, { cls: `big ${saved ? '' : 'primary'}` })}${hs.length ? btn('High scores', 'scores', {}, { cls: 'big ghost' }) : ''}</div></section>`;
  if (S.scene) { S.scene.setCity(saved ? saved.world.currentCity : 'Miami'); S.scene.setAir('Dusk', 'clear'); S.scene.setHeat(false); S.scene.setInsets(0, 0, 0, 0); S.scene.setView('title'); }
}
function scores() {
  const hs = Core.loadHighScores();
  return ask({ title: 'High scores', body: `<ol class="scores">${hs.map((h) => `<li><b>${esc(h.name)}</b><span>${plain(h.title)}, day ${h.day}</span><em>${h.score.toLocaleString()}</em></li>`).join('')}</ol>`, buttons: [{ label: 'Close', value: true }], dismiss: true });
}
const NAMES = ['La Corona', 'Casa Negra', 'Los Cuervos', 'The Quiet Hand', 'Nueve', 'Saint Street'];
async function newGame(prev) {
  let pick = 'streetKid'; const val = { n: prev ? prev.character.name : '', c: prev ? prev.cartel.name : NAMES[Math.floor(Math.random() * NAMES.length)] };
  const cards = () => Object.entries(Core.BACKSTORIES).map(([id, b]) => { const s = b.stats, best = Object.entries(s).sort((x, y) => y[1] - x[1]).slice(0, 2).map(([k]) => ({ charisma: 'charm', stealth: 'stealth', intimidation: 'muscle', streetSmarts: 'street smarts', stamina: 'stamina' }[k])); return `<button type="button" class="origin" data-o="${id}" aria-pressed="${pick === id}"><b>${b.label}</b><span>${plain(b.description)}</span><small>${b.startingCity}. ${money(b.startingCash)}, owes ${money(b.startingDebt)}. ${id === 'cartelRecruit' ? 'Even all round' : `Strong on ${best.join(' and ')}`}.</small></button>`; }).join('');
  const go = await ask({ title: prev ? 'Run it back' : 'New game', cls: 'wide', body: `<div class="form"><label>Your name<input id="nm" maxlength="18" value="${esc(val.n)}" autocomplete="off" placeholder="Boss"></label><label>Your cartel<input id="cn" maxlength="24" value="${esc(val.c)}" autocomplete="off"></label></div><div class="origins">${cards()}</div>${!prev && Engine.loadGame() ? '<p class="note">This replaces your saved game.</p>' : ''}`, buttons: [{ label: 'Start', value: true }, { label: 'Back', value: false, cls: 'ghost' }], dismiss: false,
    wire: (m, done) => { m.addEventListener('input', () => { val.n = $('#nm').value; val.c = $('#cn').value; }); $('.origins', m).onclick = (e) => { const b = e.target.closest('[data-o]'); if (b) { pick = b.dataset.o; $$('.origin', m).forEach((x) => x.setAttribute('aria-pressed', x === b)); sfx('Click'); } }; $('.form', m).onkeydown = (e) => { if (e.key === 'Enter') { val.n = $('#nm').value; val.c = $('#cn').value; done(true); } }; } });
  if (!go) return prev ? title() : undefined;
  const name = val.n.trim() || 'Boss', cn = val.c.trim() || `Casa ${name}`;
  S.game = prev ? Engine.newGamePlus(prev, name, pick, cn) : Engine.newGame(name, pick, cn);
  await enter();
  await ask({ title: `${esc(S.game.world.currentCity)}, day 1`, body: `<p>You owe Viktor ${money(S.game.resources.debt)} and he adds interest every morning. There is no deadline, but he gets rougher while you owe him.</p><ul class="lines"><li><b>Sell.</b> Buy low, carry it, sell high. Working a corner pays best.</li><li><b>Build.</b> Hire dealers, enforcers, chemists, growers and haulers under Cartel.</li><li><b>Take ground.</b> Every district you win pays you daily and gives your people somewhere to work.</li><li><b>Climb.</b> Trade shows what it takes to reach Distributor, Wholesaler and Jefe.</li></ul>`, buttons: [{ label: 'Get to work', value: true }] });
}
async function enter() { S.screen = 'game'; S.tab = 'market'; S.sub = {}; S.open = null; S.city = null; document.body.className = 'playing'; shell(); draw(); syncScene({ cut: true }); musicSync(); if (S.game.marketCredit) { toast(`Prices were reset to a new market. ${money(S.game.marketCredit)} added for stock that lost value.`, 'gold'); delete S.game.marketCredit; Core.saveGame(S.game); } if (S.game.battle) await afterBattle(await playBattle()); }

// ---- Shell and HUD ------------------------------------------------------------

function shell() {
  app.innerHTML = `<header class="hud" id="hud"></header><div class="caption" id="caption"></div><section class="panel" aria-label="Game panel"><nav class="tabs" role="tablist">${TABS.map(([id, n], i) => `<button role="tab" data-a="tab" data-v="${id}" title="${n} (${i + 1})">${ic(id)}<span>${n}</span><i class="badge"></i></button>`).join('')}</nav><div class="view" id="view" tabindex="-1"></div></section>`;
}
const meter = (icon, v, max, cls, t) => `<span class="meter ${cls}" title="${t}">${ic(icon)}${bar(v, max)}<b>${Math.round(v)}</b></span>`;
function hud() {
  const g = S.game, r = g.resources, heat = g.heat.cities[g.world.currentCity] || 0, un = Phone.getUnreadCount(g), risk = g.inventory.gear.some((x) => x.id === 'scanner') ? Engine.policeRisk(g) : null;
  $('#hud').innerHTML = `<div class="who"><b>${esc(g.cartel.name)}</b><span>${Ladder.rank(g).name}, level ${g.character.level}</span></div>
    <div class="cash"><b id="cash">${money(r.cash)}</b><span>${r.debt ? `Owes ${short(r.debt)}, ${Math.round(r.debtInterestRate * 100)}% a day` : r.bank ? `${short(r.bank)} banked` : 'No debt'}</span></div>
    <div class="meters">${meter('heart', g.character.health, g.character.maxHealth, g.character.health < 35 ? 'low' : 'hp', 'Health')}${meter('heat', heat, 100, heat > 50 ? 'low' : 'ht', `Heat in ${g.world.currentCity}${risk !== null ? `, ${Math.round(risk * 100)}% chance of a stop` : ''}`)}</div>
    <div class="clock"><span class="day">${ic(g.world.period === 2 ? 'moon' : 'sun')}Day ${g.world.day}<small>${TIME[g.world.period]}</small></span><span class="moves" title="Moves left" aria-label="${plural(g.world.moves, 'move')} left">${Array.from({ length: Engine.maxMoves(g) }, (_, i) => `<i class="${i < g.world.moves ? 'on' : ''}"></i>`).join('')}</span><button class="btn ${g.world.moves ? '' : 'primary'} next" data-a="next" title="Move the clock on (N)">${ic('next')}<span>${TIME[(g.world.period + 1) % 3]}</span></button></div>
    <button class="icon" data-a="phone" aria-label="Phone${un ? `, ${un} unread` : ''}" title="Phone (P)">${ic('phone')}${un ? `<i class="badge on">${un}</i>` : ''}</button>`;
  const loc = Engine.here(g), w = Engine.getWeather(g);
  $('#caption').innerHTML = `<b>${esc(g.world.currentCity)}</b><span>${loc ? plain(loc.name) + '. ' : ''}${{ clear: ['Clear skies', 'Clear', 'Clear night'][g.world.period], cloudy: 'Overcast', rain: 'Rain', fog: 'Fog', storm: 'Storm' }[w]}${w === 'rain' || w === 'fog' || w === 'storm' ? ', fewer patrols' : ''}</span>`;
  $$('.tabs button').forEach((b) => { b.setAttribute('aria-selected', b.dataset.v === S.tab); const n = { you: g.character.statPoints + g.progression.skillPoints, trade: g.cartel.accounts.filter((a) => a.short).length, market: g.orders.filter((o) => o.city === g.world.currentCity).length }[b.dataset.v]; const i = $('.badge', b); i.className = `badge ${n ? 'on dotted' : ''}`; });
}
export function draw(top) {
  if (S.screen !== 'game') return; const v = $('#view'), y = v.scrollTop, f = document.activeElement, key = f && f.dataset && f.dataset.a ? `[data-a="${f.dataset.a}"]${f.dataset.v !== undefined ? `[data-v="${CSS.escape(f.dataset.v)}"]` : ''}${f.dataset.id ? `[data-id="${CSS.escape(f.dataset.id)}"]` : ''}` : null, inView = f && v.contains(f);
  hud(); v.innerHTML = TABS.find((t) => t[0] === S.tab)[2](S.game); v.scrollTop = top ? 0 : y; $$('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.v === S.tab));
  if (inView && key) { const n = $(key, v); if (n) n.focus({ preventScroll: true }); }
}

// ---- Events ----------------------------------------------------------------------

async function run(events = []) {
  const q = [...events], more = async (r) => { if (r && r.events) q.push(...r.events); };
  while (q.length) {
    const e = q.shift(), g = S.game; if (!g || (g.gameOver && e.type !== 'gameover')) continue; hud();
    switch (e.type) {
      case 'notice': toast(e.text); break;
      case 'achievement': sfx('Achievement'); toast(`Achievement: ${e.name}`, 'gold'); break;
      case 'levelup': sfx('LevelUp'); toast(`Level ${e.level}. New points to spend under You.`, 'gold'); break;
      case 'rank': toast(`Word is out. You are ${plain(e.tier.name || e.tier)} now.`, 'gold'); break;
      case 'promotion': sfx('Achievement'); await ask({ title: `You made ${e.name}`, cls: 'win', body: `<p class="lead">${e.text}</p><p class="note">${{ 1: 'Supply street dealers under Trade.', 2: 'Lots, contracts and convoys are open under Trade. Your stashes hold more.', 3: 'Street tax is up 50%.' }[e.rank]} You can now bring ${e.squad} people to a fight.</p>` }); break;
      case 'day': if (e.lines.length) { const t = e.lines.reduce((a, l) => a + (l.amount || 0), 0); await ask({ title: `Day ${e.day}`, body: `<ul class="ledger">${e.lines.map((l) => `<li class="${l.good ? 'good' : 'bad'}"><span>${plain(l.text)}</span>${l.amount !== undefined ? `<b>${l.amount > 0 ? '+' : ''}${money(l.amount)}</b>` : ''}</li>`).join('')}</ul>${t ? `<p class="total"><span>Overnight</span><b class="${t >= 0 ? 'good' : 'bad'}">${t > 0 ? '+' : ''}${money(t)}</b></p>` : ''}`, dismiss: true }); } break;
      case 'beat': { const c = await ask({ title: plain(e.title), cls: 'story', body: e.messages.map((m) => `<p>${plain(typeof m === 'string' ? m : m.text || '')}</p>`).join(''), buttons: e.choices ? e.choices.map((x) => ({ label: plain(x.text), value: x.index, off: x.locked })) : undefined }); if (e.choices) await more(Engine.chooseBeat(g, e.id, c)); break; }
      case 'dilemma': { const d = e.dilemma; await more(Engine.chooseDilemma(g, d.id, await ask({ title: plain(d.title), cls: 'story', body: `<p>${plain(d.description)}</p>`, buttons: d.choices.map((x, i) => ({ label: plain(x.text), value: i })) }))); break; }
      case 'event': await ask({ title: plain(e.event.title), body: `<p>${plain(e.event.message || e.event.description)}</p><ul class="lines">${(e.event.changes || []).map((c) => `<li class="${c.good ? 'good' : c.good === false ? 'bad' : ''}">${plain(c.text)}</li>`).join('')}</ul>`, dismiss: true }); break;
      case 'encounter': await more(await encounter(e.encounter)); break;
      case 'raid': { sfx(e.foe === 'police' ? 'Siren' : 'Alert'); if (S.scene) S.scene.setView('confront', { kind: e.foe === 'police' ? 'police' : 'crew' }); const hold = Cartel.holdChance(g, e.districtId, e.power), sq = await pickSquad({ title: `${e.name} is under attack`, text: `${Cartel.foeName(e.foe)} ${e.foe === 'police' ? 'are' : 'is'} at ${e.name}. Go yourself, or trust your guards.`, power: e.power, foe: e.foe, enemies: guess(e.power, e.foe), backLabel: 'Leave it to the guards', backNote: `${Math.round(hold * 100)}% to hold` });
        if (sq) { Engine.startBattle(g, e.districtId, sq, { foe: e.foe, power: e.power }); q.unshift(...(await afterBattle(await playBattle(), true))); } else { const r = Engine.leaveRaid(g, e); toast(r.message, r.success ? 'good' : 'bad'); await more(r); } break; }
      case 'skirmish': { sfx(e.foe === 'police' ? 'Siren' : 'Alert'); if (S.scene) S.scene.setView('confront', { kind: e.foe === 'police' ? 'police' : 'crew' }); const back = { corner: 'Pay them off', patrol: 'Ditch it and walk', collect: 'Let it go', convoy: 'Give up the load' }[e.kind], sq = await pickSquad({ title: e.name, text: e.text, power: e.power, foe: e.foe, enemies: guess(e.power, e.foe), backLabel: back });
        if (sq) { Engine.startSkirmish(g, e, sq); q.unshift(...(await afterBattle(await playBattle(), true))); } else { const r = Engine.yieldSkirmish(g, e); toast(r.message, 'bad'); await more(r); } break; }
      case 'gameover': await gameOver(e); return;
    }
  }
}
const guess = (p, foe) => (foe === 'police' ? Math.max(2, Math.min(5, 2 + Math.floor(p / 3))) : p <= 2 ? 2 : p <= 4 ? 3 : p <= 7 ? 4 : 5);
async function afterBattle(r, defer) { await battleReport(r); syncScene({ cut: true }); draw(); if (defer) return r.events || []; await run(r.events); return []; }

async function encounter(enc) {
  const g = S.game, police = ['police_bust', 'dea_raid'].includes(enc.type), sc = S.scene;
  sfx(police ? 'Siren' : 'Alert'); if (sc) sc.setView(enc.isPositive ? place(g) : 'confront', { kind: police ? 'police' : 'crew' });
  const canChase = sc && Engine.canDrive(enc), sk = Engine.encounterSkirmish(enc);
  let act, r;
  for (;;) {
    act = await ask({ title: plain(enc.title), cls: 'encounter', body: `<p>${plain(enc.description)}</p>${enc.enemy && !enc.isPositive ? `<p class="note">${plain(enc.enemy.name)}, strength ${enc.enemy.strength}</p>` : ''}`, buttons: enc.options.map((o) => ({ value: o.action, off: o.cost > g.resources.cash, cls: o.action === 'fight' ? 'danger' : '', label: { fight: 'Fight', run: canChase ? 'Drive' : 'Run', bribe: `Pay ${money(o.cost)}`, bluff: 'Talk', collect: 'Take it' }[o.action] || plain(o.label), note: o.action === 'fight' ? `${Cartel.estimate(g, sk.power, Cartel.getAvailableFighters(g).slice(0, Cartel.maxSquad(g)).map((s) => s.id), sk.foe, sk.count)} with your people` : o.action === 'run' && canChase ? 'Lose them yourself' : o.action === 'collect' ? '' : `${o.chance}%` })) });
    if (act !== 'fight') break;
    const sq = await pickSquad({ title: enc.title, power: sk.power, foe: sk.foe, count: sk.count, enemies: sk.count || guess(sk.power, sk.foe), backLabel: 'Think again' }); if (!sq) continue;
    Engine.startSkirmish(g, sk, sq); return { events: await afterBattle(await playBattle(), true) };
  }
  if (act === 'run' && canChase) { const c = await playChase(Combat.getChaseSetup(g, enc.enemy)); r = Engine.finishChase(g, enc, c.escaped, c.hits); r.narrative = c.escaped ? (c.hits ? `You lose them in traffic with ${plural(c.hits, 'dent')} to show for it.` : 'You lose them in traffic without a scratch.') : 'One knock too many. They box you in on the shoulder.'; } else r = Engine.actOnEncounter(g, enc, act);
  sfx(r.success ? 'CashRegister' : 'Error'); syncScene({ cut: act === 'run' && canChase }); draw();
  await ask({ title: r.success ? { run: 'You got away', bribe: 'Paid off', bluff: 'They bought it', collect: 'Lucky day' }[act] || 'You won' : 'It went badly', cls: r.success ? 'win' : 'loss', body: `<p>${plain(r.narrative)}</p><ul class="lines">${changes(r.consequences || {})}</ul>` });
  return r;
}
async function gameOver(e) {
  sfx(e.reason === 'retired' ? 'Achievement' : 'Error'); const prev = S.game; if (S.scene) { S.scene.setAir(e.reason === 'retired' ? 'Morning' : 'Night', e.reason === 'retired' ? 'clear' : 'rain'); S.scene.setInsets(0, 0, 0, 0); S.scene.setView('aerial'); } document.body.className = 'title'; app.innerHTML = ''; S.screen = 'over';
  const again = await ask({ title: plain(e.title), cls: 'story wide', body: `${e.narrative.map((n) => `<p>${plain(n)}</p>`).join('')}<p class="score">${e.score.toLocaleString()}<small>${e.rank && e.rank <= 10 ? `Number ${e.rank} on this device` : 'Final score'}</small></p>${typeof e.breakdown === 'object' ? `<dl class="list">${Object.entries(e.breakdown).filter(([, v]) => typeof v === 'number' && v).map(([k, v]) => `<div><dt>${plain(k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()))}</dt><dd>${Math.round(v).toLocaleString()}</dd></div>`).join('')}</dl>` : ''}`, buttons: e.reason === 'retired' ? [{ label: 'Run it back', note: 'Harder, with bonuses', value: 'plus', cls: 'primary' }, { label: 'Main menu', value: 'menu' }] : [{ label: 'New game', value: 'new', cls: 'primary' }, { label: 'Main menu', value: 'menu' }] });
  S.game = null; title(); if (again === 'plus') newGame(prev); else if (again === 'new') newGame();
}

// ---- Phone -------------------------------------------------------------------------

async function phone() {
  const g = S.game, l = [...g.phone.messages].reverse().slice(0, 40);
  await ask({ title: 'Phone', cls: 'phone', dismiss: true, buttons: [{ label: 'Close', value: true }], body: l.map((m) => `<article class="msg ${m.read ? '' : 'unread'}"><b>${plain(m.sender || m.from)}</b><span class="note">Day ${m.day}, ${(TIME[m.period] || m.period || '').toString().toLowerCase()}</span><p>${plain(m.text || m.body)}</p></article>`).join('') || '<p class="empty">No messages.</p>' });
  Phone.markAllRead(g); Core.saveGame(g); hud();
}
async function meet(id) {
  const g = S.game, r = Engine.meetContact(g, id); if (!r.success) return after(r);
  draw(); let node = r.dialogueId && NPCs.getDialogue(r.contact.id, r.dialogueId), key = 'start';
  if (r.message) await ask({ title: plain(r.contact.fullName), face: face(r.contact), body: `<p>${plain(r.message)}</p>` });
  let guard = 0;
  while (node && guard++ < 30) {
    const ch = node.choices || [], c = await ask({ title: plain(r.contact.fullName), face: face(r.contact), cls: 'story', body: `<p>${plain(node.text)}</p>`, buttons: ch.length ? ch.map((x, i) => ({ label: plain(x.text), value: i })) : [{ label: 'Leave', value: -1 }] });
    if (c < 0) break; const s = NPCs.progressDialogue(g, r.contact.id, r.dialogueId, key, c); if (!s || !s.success || !s.nextNode) break;
    key = typeof s.nextNode === 'string' ? s.nextNode : s.nextNode.id; node = typeof s.nextNode === 'object' && s.nextNode.text ? s.nextNode : NPCs.getDialogue(r.contact.id, r.dialogueId, key);
  }
  Core.saveGame(g); draw(); await run(r.events);
}

// ---- Actions ------------------------------------------------------------------------

async function after(r, { sound, scene } = {}) {
  if (!r) return; if (r.message) toast(r.message, r.success ? 'good' : 'bad'); sfx(r.success ? sound || 'Click' : 'Error');
  if (S.game && !S.game.gameOver) { draw(); if (scene) syncScene(); }
  await run(r.events); if (S.screen === 'game') { draw(); if (scene || (S.scene && S.scene.view === 'confront')) syncScene(); }
}
const amt = (id) => Math.floor(+($(`#${id}`) || {}).value || 0);
const A = {
  continue: async () => { S.game = Engine.loadGame(); if (S.game) await enter(); else title(); }, new: () => newGame(), scores,
  menu: () => { Core.saveGame(S.game); title(); },
  tab: (d) => { S.tab = d.v; S.open = null; if (d.v !== 'travel') S.city = null; draw(true); }, sub: (d) => { S.sub[S.tab] = d.v; S.open = null; draw(true); },
  open: (d) => { S.open = S.open === d.v ? null : d.v; if (S.tab === 'market' && S.open) { S.side = Economy.getQty(S.game, d.v) ? 'sell' : 'buy'; S.qty = maxQty(S.game, d.v); if (S.side === 'buy') S.qty = Math.max(1, Math.floor(S.qty / 2)); } draw(); const t = $('.ticket'); if (t) t.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' }); },
  city: (d) => { S.city = d.v; draw(); }, side: (d) => { S.side = d.v; S.qty = d.v === 'sell' ? Economy.getQty(S.game, S.open) : Math.max(1, Math.floor(maxQty(S.game, S.open) / 2)); draw(); }, frac: (d) => { S.qty = Math.max(1, Math.floor(maxQty(S.game, S.open) * d.v)); draw(); },
  buy: (d) => after(Engine.buy(S.game, d.v, S.qty), { sound: 'Buy' }), sell: (d) => after(Engine.sell(S.game, d.v, S.qty), { sound: 'Sell' }), deliver: (d) => after(Engine.deliver(S.game, d.id), { sound: 'CashRegister' }),
  corner: (d) => after(Engine.workCorner(S.game, d.v), { sound: 'CashRegister' }), plug: (d) => after(Engine.buyFromPlug(S.game, d.id, d.v, +d.n), { sound: 'Buy' }), cook: (d) => after(Engine.cook(S.game, d.v, +d.n)),
  cut: async (d) => { const g = S.game, n = Math.min(Economy.getQty(g, d.v), Economy.labCapacity(g).left), p = Economy.previewCut(g, d.v, n); if (p.added <= 0) return toast('No room for the extra weight.', 'bad'); if (await ask({ title: `Cut ${n} ${d.v}?`, body: `<p>You get ${p.added} more units. Purity goes from ${Math.round(Economy.getQuality(g, d.v))}% to ${Math.round(p.quality)}%, and weaker product sells for less. Under 50% it costs you rep.</p>`, buttons: [{ label: 'Cut it', value: true }, { label: 'Leave it', value: false }], dismiss: false })) after(Engine.cut(g, d.v, n)); },
  store: (d) => after(Engine.store(S.game, d.v, +d.n)), collect: (d) => after(Engine.collect(S.game, d.v, +d.n)),
  visit: (d) => after(Engine.visit(S.game, d.id), { scene: true }), scout: () => after(Engine.scout(S.game)), scoutcity: (d) => after(Engine.scoutCity(S.game, d.v), { sound: 'Cash' }), clinic: () => after(Engine.clinic(S.game)), laylow: () => after(Engine.layLow(S.game)), meet: (d) => meet(d.id),
  recruit: (d) => after(Engine.recruit(S.game, d.id)), firenpc: async (d) => { if (await sure('Let them go?', 'They may not take it well.')) after(Engine.fire(S.game, d.id)); },
  startjob: (d) => after(Engine.startQuest(S.game, d.id)), work: (d) => after(Engine.workQuest(S.game, d.id, d.v)), choose: (d) => after(Engine.chooseQuest(S.game, d.id, +d.n)),
  hire: (d) => after(Engine.hire(S.game, d.id), { sound: 'CashRegister' }), dismiss: async (d) => { const s = Cartel.soldier(S.game, d.id); if (await sure(`Let ${esc(s.name)} go?`, 'You lose their experience for good.')) after(Engine.dismiss(S.game, d.id)); },
  assign: (d) => after(Engine.assign(S.game, d.id, d.v || null)), route: (d) => after(Engine.setRoute(S.game, d.id, $('#rf').value, $('#rt').value, null)), build: (d) => after(Engine.buildSite(S.game, d.id, d.v)), upsite: (d) => after(Engine.upgradeSite(S.game, d.id)), arms: () => after(Engine.upgradeArms(S.game)),
  attack: async (d) => { const g = S.game, { d: x } = Cartel.findDistrict(g, d.id); if (S.scene) S.scene.setView('confront', { kind: 'crew' }); const sq = await pickSquad({ title: `Take ${x.name}`, text: x.stronghold ? `This is where ${Cartel.foeName(x.owner)} keeps its best people. The boss will be there.` : '', power: x.power, foe: x.owner, enemies: guess(x.power) }); if (!sq) return syncScene(); const r = Engine.startBattle(g, d.id, sq); if (!r.success) { syncScene(); return after(r); } await afterBattle(await playBattle()); draw(); },
  front: (d) => after(Engine.front(S.game, d.id, d.v, +d.n), { sound: 'CashRegister' }), collectdebt: (d) => after(Engine.collectDebt(S.game, d.id)), forgive: (d) => after(Engine.forgive(S.game, d.id)), buylot: (d) => after(Engine.buyLot(S.game, d.id), { sound: 'Buy' }), convoy: (d) => after(Engine.sendConvoy(S.game, d.id, d.v), { sound: 'CashRegister' }),
  go: async (d) => { const g = S.game, r = Engine.travel(g, d.v); if (!r.success) return after(r); sfx('Travel'); S.city = null; S.tab = 'market'; S.open = null; if (S.scene) { document.body.classList.add('driving'); S.scene.setInsets(0, 0, 0, 0); const skip = () => S.scene.skipTravel(); addEventListener('pointerdown', skip); addEventListener('keydown', skip); await S.scene.travel(d.v, { time: TIME[g.world.period], weather: Engine.getWeather(g) }); removeEventListener('pointerdown', skip); removeEventListener('keydown', skip); document.body.classList.remove('driving'); } draw(true); syncScene(); musicSync(); await after({ ...r, message: '' }); },
  next: async () => { const g = S.game; if (g.world.moves === Engine.maxMoves(g) && g.world.day < 3 && !S.warned) { S.warned = 1; if (!(await ask({ title: 'Move the clock on?', body: `<p>You still have ${plural(g.world.moves, 'move')}. Visiting places, scouting and working a corner each use one. Buying and selling at market is free.</p>`, buttons: [{ label: 'Move on', value: true }, { label: 'Stay', value: false }], dismiss: false }))) return; } const r = Engine.endPeriod(g); S.open = null; draw(); syncScene(); musicSync(); await after(r); },
  repay: () => after(Engine.repay(S.game, amt('debt')), { sound: 'CashRegister' }), repayall: () => after(Engine.repay(S.game, Math.min(S.game.resources.cash, S.game.resources.debt)), { sound: 'CashRegister' }), borrow: () => after(Engine.borrow(S.game, amt('debt'))),
  deposit: () => after(Engine.deposit(S.game, amt('bank'))), depositq: () => after(Engine.deposit(S.game, Math.min(S.game.resources.cash, Economy.quietDepositLimit(S.game).left))), withdraw: () => after(Engine.withdraw(S.game, amt('bank'))),
  hide: () => after(Engine.stashCash(S.game, S.game.world.currentCity, amt('safe'))), unhide: () => after(Engine.retrieveCash(S.game, S.game.world.currentCity, amt('safe'))), safehouse: () => after(Engine.buySafeHouse(S.game, S.game.world.currentCity)), business: (d) => after(Engine.buyBusiness(S.game, S.game.world.currentCity, d.v)),
  stat: (d) => after(Engine.allocateStat(S.game, d.v)), perk: (d) => after(Engine.unlockPerk(S.game, d.v, +d.n), { sound: 'LevelUp' }), weapon: (d) => after(Engine.buyWeapon(S.game, d.id), { sound: 'Buy' }), equip: (d) => after(Engine.equip(S.game, d.id)), gear: (d) => after(Engine.buyGear(S.game, d.id), { sound: 'Buy' }), upgrade: (d) => after(Engine.buyUpgrade(S.game, d.id), { sound: 'Buy' }),
  toggle: (d) => { const s = S.game.settings; s[d.v] = s[d.v] === false; Core.saveGame(S.game); musicSync(); draw(); }, phone,
  retire: async () => { if (await sure('Walk away for good?', 'This ends the run and records your score.')) after(Engine.retire(S.game)); }
};
const sure = (t, b) => ask({ title: t, body: `<p>${b}</p>`, buttons: [{ label: 'Yes', value: true, cls: 'danger' }, { label: 'No', value: false }], dismiss: false });
function musicSync() { const A = window.Audio, g = S.game; if (!A || !A.isInitialized || !A.isInitialized()) return; try { A.setMusicOn(!g || g.settings.musicOn !== false); if (g && g.settings.musicOn !== false) { A.setMusicForContext && A.setMusicForContext(g.world.period === 2 ? 'night' : 'market'); if (!A.isPlaying()) A.startBeat(); } } catch (_) { /* no audio device */ } }

async function act(name, data) {
  if (S.busy || !A[name]) return; S.busy = true;
  try { await A[name](data || {}); } catch (e) { console.error(e); toast('Something went wrong there. Your game is saved.', 'bad'); if (S.screen === 'game') draw(); } finally { S.busy = false; }
}
app.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) act(b.dataset.a, b.dataset); });
app.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.pin')) { e.preventDefault(); act('city', e.target.dataset); } });
// The street keeps trading while you look at the board.
setInterval(() => { if (S.game && S.screen === 'game' && S.tab === 'market' && !S.busy && !document.hidden && !modalOpen() && !S.game.battle && !S.game.gameOver) tick(S.game); }, 2600);
app.addEventListener('input', (e) => { if (e.target.id !== 'qty' && e.target.id !== 'qtyn') return; const m = maxQty(S.game, S.open); S.qty = Math.max(0, Math.min(m, Math.floor(+e.target.value || 0))); const o = $(e.target.id === 'qty' ? '#qtyn' : '#qty'); if (o) o.value = S.qty; $('#quote').innerHTML = quote(S.game, S.open); });
app.addEventListener('change', (e) => { const c = e.target.dataset.c; if (c === 'product') act2(Engine.setProduct(S.game, e.target.dataset.id, e.target.value)); else if (c === 'quality') { if (S.scene) S.scene.quality(e.target.value); } });
const act2 = (r) => after(r);
addEventListener('keydown', (e) => {
  if (S.screen !== 'game' || modalOpen() || S.busy || $('#overlay').className || e.target.matches('input, select') || e.ctrlKey || e.metaKey || e.altKey) return;
  const t = TABS[+e.key - 1]; if (t) act('tab', { v: t[0] }); else if (e.key.toLowerCase() === 'n') act('next'); else if (e.key.toLowerCase() === 'p') act('phone');
});
addEventListener('pointerdown', () => { try { if (window.Audio && !window.Audio.isInitialized()) { window.Audio.init(); musicSync(); } } catch (_) { /* no audio device */ } }, { once: true });
let buzz = 0; window.onPhoneMessage = () => { if (Date.now() - buzz > 800) { buzz = Date.now(); sfx('PhoneVibrate'); } if (S.screen === 'game') setTimeout(() => S.screen === 'game' && hud(), 0); };
addEventListener('scene-thunder', () => {});

// ---- Start ----------------------------------------------------------------------------

title(); document.body.classList.remove('booting');
try {
  const { start } = await import('/js/scene/index.js'); S.scene = await start($('#scene')); document.body.classList.add('lit');
  if (S.screen === 'title') title(); else if (S.screen === 'game') syncScene({ cut: true });
} catch (e) { console.warn('3D scene unavailable, playing without it.', e.message); document.body.classList.add('no3d'); }
window.Game = S;
