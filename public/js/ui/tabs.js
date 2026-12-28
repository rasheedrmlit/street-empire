import { face } from './faces.js';
import { S, esc, plain, money, short, plural, ic, btn, bar, spark } from './kit.js';
const { Economy, World, Cartel, Ladder, Engine, NPCs, Story, Progression, Combat, Core } = window;
const pct = (n) => `${Math.round(n)}%`;
const subTabs = (tab, list) => { S.sub[tab] ||= list[0][0]; return `<div class="subs" role="tablist">${list.map(([id, n]) => `<button role="tab" aria-selected="${S.sub[tab] === id}" data-a="sub" data-v="${id}">${n}</button>`).join('')}</div>`; };
const empty = (t) => `<p class="empty">${t}</p>`;
const own = (g) => Object.keys(g.inventory.drugs).filter((d) => g.inventory.drugs[d] > 0);

// ---- Market -----------------------------------------------------------------

export function market(g) {
  const names = [...Economy.DRUG_NAMES], loc = Engine.here(g);
  const orders = g.orders.filter((o) => o.city === g.world.currentCity);
  let h = `<header class="ph"><h1>Market</h1><p>${esc(loc ? loc.name : g.world.currentCity)}${loc && loc.priceModifier !== 1 ? `, prices ${loc.priceModifier > 1 ? '+' : ''}${pct((loc.priceModifier - 1) * 100)}` : ''}</p><span class="cap" title="Carrying">${Core.getInventoryCount(g)}<i>/${g.inventoryLimit}</i></span></header>`;
  if (g.marketEvent && g.marketEvent.city === g.world.currentCity) h += `<p class="flag">${plain(g.marketEvent.title)}. Prices ${g.marketEvent.multiplier > 1 ? 'up' : 'down'} ${pct(Math.abs(g.marketEvent.multiplier - 1) * 100)}.</p>`;
  orders.forEach((o) => { h += `<div class="order"><div><b>${plain(o.who)} wants ${o.qty} ${o.drug}</b><span>${money(o.unit)} each, until day ${o.expires}</span></div>${btn('Deliver', 'deliver', { id: o.id }, { cls: 'primary sm', off: Economy.getQty(g, o.drug) < o.qty ? `You have ${Economy.getQty(g, o.drug)}` : '' })}</div>`; });
  h += '<div class="rows market"><div class="row head"><span>Product</span><span>Trend</span><span>Price</span><span>Held</span></div>';
  h = h.replace('<div class="rows market">', `<div class="tape" aria-hidden="true"><span class="live">Live</span><span id="tape">${tapeText(S.tape)}</span></div>${news(g)}<div class="rows market">`);
  names.forEach((d) => {
    const q = Economy.getQty(g, d), D = Economy.DRUGS[d]; if (D.crafted && !q) return;
    const buy = Economy.quoteBuy(g, d, 1).unit, sell = Economy.quoteSell(g, d, 1).unit, t = Economy.getPriceTrend(g, d), avg = Economy.getAvgCost(g, d), pl = q ? sell - avg : 0;
    h += `<button class="row ${S.open === d ? 'open' : ''} ${q ? 'have' : ''}" data-a="open" data-v="${d}" data-drug="${d}" aria-expanded="${S.open === d}"><span class="nm"><code>${D.code}</code><span>${d}${stateTag(g, d)}</span></span><span class="tr ${t > 0.01 ? 'up' : t < -0.01 ? 'dn' : ''}">${spark(g.priceHistory[d])}<em>${t > 0 ? '+' : ''}${pct(t * 100)}</em></span><span class="pr">${money(g.prices[d])}</span><span class="hd">${q ? `<b>${q}</b><em class="${pl >= 0 ? 'good' : 'bad'}">${pl >= 0 ? '+' : ''}${short(pl)}</em>` : '<i>0</i>'}</span></button>`;
    if (S.open === d) h += ticket(g, d, buy, sell, q);
  });
  return h + '</div>' + plugs(g) + lab(g);
}

const LEVEL = { short: 'Shortage', tight: 'Short supply', even: '', loose: 'Plenty', flooded: 'Flooded' };
const stateTag = (g, d) => { const m = Economy.getMarketState(g, d), l = m.level, wild = m.mood === 'wild' ? 'Volatile' : ''; return LEVEL[l] || wild ? `<small class="lv ${l}">${[LEVEL[l], wild && (LEVEL[l] ? 'volatile' : wild)].filter(Boolean).join(', ')}</small>` : ''; };
export const tapeText = (t) => (t ? `${t.qty} ${t.drug} ${t.buy ? 'bought' : 'sold'} at ${money(t.price)}` : 'Watching the street');
function news(g) { const l = g.market[g.world.currentCity].news || []; return l.length ? `<ul class="news">${l.map((n) => `<li class="${n.s < 1 || n.q > 1 ? 'up' : 'dn'}"><b>${n.drugs.length > 2 ? { hard: 'Hard product', party: 'Party product', psychedelic: 'Psychedelics', pharma: 'Pills' }[Economy.DRUGS[n.drugs[0]].category] || n.drugs.join(', ') : n.drugs.join(', ')}</b>${esc(n.text)}</li>`).join('')}</ul>` : ''; }
/** Supply against demand, why it is so, and where it is heading. */
function balance(g, d) {
  const m = Economy.getMarketState(g, d), w = (x) => Math.max(4, Math.min(100, x * 50)), row = (n, x, c) => `<div class="sd ${c}"><span>${n}</span><i><b style="width:${w(x).toFixed(0)}%"></b></i><em>${pct(x * 100)}</em></div>`;
  return `<div class="balance">${row('Supply', m.supply, 's')}${row('Demand', m.demand, 'd')}<p class="note">${esc(m.why)}. ${m.next > 0 ? '<b class="good">Stock is running down.</b>' : m.next < 0 ? '<b class="bad">Stock is building up.</b>' : 'Stock is steady.'}</p>${range(g, d)}</div>`;
}
/** Where today's price sits between its recent low and high here. */
function range(g, d) {
  const now = g.prices[d], h = [...(g.market[g.world.currentCity].history[d] || []), now], lo = Math.min(...h), hi = Math.max(...h), at = hi > lo ? (now - lo) / (hi - lo) * 100 : 50;
  return `<div class="range"><span>${money(lo)}<small>recent low</small></span><i><b style="left:${at.toFixed(0)}%"></b></i><span>${money(hi)}<small>recent high</small></span></div>`;
}
/** Refresh the open board in place after a few seconds of street trade. */
export function tick(g) {
  const t = S.tape = Economy.pulse(g), el = document.getElementById('tape'); if (!el) return;
  el.textContent = tapeText(t);
  t.moves.forEach((m) => {
    const r = document.querySelector(`.row[data-drug="${m.drug}"]`); if (!r) return; const p = r.querySelector('.pr'), txt = money(m.price); if (p.textContent === txt) return;
    p.textContent = txt; p.classList.remove('tick-up', 'tick-dn'); void p.offsetWidth; p.classList.add(m.change > 0 ? 'tick-up' : 'tick-dn');
    const q = Economy.getQty(g, m.drug), em = r.querySelector('.hd em'); if (q && em) { const pl = Economy.quoteSell(g, m.drug, 1).unit - Economy.getAvgCost(g, m.drug); em.textContent = `${pl >= 0 ? '+' : ''}${short(pl)}`; em.className = pl >= 0 ? 'good' : 'bad'; }
  });
  const d = S.open, box = document.getElementById('quote'); if (!Economy.DRUGS[d] || !box || box.contains(document.activeElement)) return;
  const max = maxQty(g, d); S.qty = Math.min(S.qty, max); ['qty', 'qtyn'].forEach((i) => { const n = document.getElementById(i); if (n) { n.max = max; if (n !== document.activeElement) n.value = S.qty; } });
  const rg = document.querySelector('.balance .range'); if (rg) rg.outerHTML = range(g, d);
  box.innerHTML = quote(g, d); const seg = document.querySelectorAll('.ticket .seg button'); if (seg.length === 2) { seg[0].textContent = `Buy ${money(Economy.quoteBuy(g, d, 1).unit)}`; seg[1].textContent = `Sell ${money(Economy.quoteSell(g, d, 1).unit)}`; }
}

export function maxQty(g, d) { return S.side === 'buy' ? Economy.maxAffordable(g, d) : Economy.getQty(g, d); }
function ticket(g, d, buy, sell, q) {
  const crafted = Economy.DRUGS[d].crafted; if (crafted) S.side = 'sell';
  const max = maxQty(g, d); S.qty = Math.max(max ? 1 : 0, Math.min(S.qty, max));
  const cap = Cartel.stashCap(g, g.world.currentCity);
  return `<div class="ticket">${balance(g, d)}<div class="seg">${['buy', 'sell'].map((s) => `<button data-a="side" data-v="${s}" aria-pressed="${S.side === s}" ${s === 'buy' && crafted ? 'disabled' : ''}>${s === 'buy' ? `Buy ${money(buy)}` : `Sell ${money(sell)}`}</button>`).join('')}</div>
    <div class="amount"><input type="range" id="qty" min="${max ? 1 : 0}" max="${max}" value="${S.qty}" ${max ? '' : 'disabled'} aria-label="Quantity"><input type="number" id="qtyn" min="0" max="${max}" value="${S.qty}" aria-label="Quantity">${[0.25, 0.5, 1].map((f) => `<button class="chip" data-a="frac" data-v="${f}">${f === 1 ? 'Max' : f * 100 + '%'}</button>`).join('')}</div>
    <div id="quote">${quote(g, d)}</div>
    ${q ? `<div class="alt">${btn(`Work the corner <small>${Math.min(q, Ladder.cornerCap(g, d))} at ${money(Ladder.cornerPrice(g, d))}</small>`, 'corner', { v: d }, { cls: 'sm', off: g.world.moves ? '' : 'No moves left' })}${cap ? btn('Put all in stash', 'store', { v: d, n: q }, { cls: 'sm' }) : ''}${Engine.atLab(g) && Economy.canCut(g, d) ? btn('Cut it', 'cut', { v: d }, { cls: 'sm' }) : ''}<span class="note">${pct(Economy.getQuality(g, d))} pure, cost you ${money(Economy.getAvgCost(g, d))}</span></div>` : ''}</div>`;
}
export function quote(g, d) {
  const max = maxQty(g, d);
  if (!max) return `<p class="note">${S.side === 'sell' ? `You aren't carrying ${d}.` : Economy.freeSpace(g) ? `One costs ${money(Economy.quoteBuy(g, d, 1).unit)}. You have ${money(g.resources.cash)}.` : 'Your pockets are full.'}</p>`;
  const r = S.side === 'buy' ? Economy.quoteBuy(g, d, S.qty) : Economy.quoteSell(g, d, S.qty), pl = r.total - Economy.getAvgCost(g, d) * S.qty;
  return `<div class="q"><span>${S.qty} at ${money(r.avg)} average${S.side === 'sell' ? `<em class="${pl >= 0 ? 'good' : 'bad'}">${pl >= 0 ? 'Profit' : 'Loss'} ${money(Math.abs(pl))}</em>` : `<em>${money(g.resources.cash - r.total)} left after</em>`}</span>${btn(`${S.side === 'buy' ? 'Buy' : 'Sell'} for ${money(r.total)}`, S.side, { v: d }, { cls: 'primary' })}</div>`;
}
function plugs(g) {
  if (!Engine.atPlug(g)) return `<p class="hint">Plugs sell below market. They only meet at the trap or the docks.</p>`;
  const l = Economy.getAvailableSuppliers(g); if (!l.length) return '';
  return `<h2 class="sec">Plugs</h2>` + l.map((s) => `<div class="card">${face(s)}<div class="card-h"><b>${plain(s.name)}</b><span class="note">${s.busted ? `Locked up until day ${s.bustedUntilDay}` : `${money(s.allowance)} left today`}</span></div><p class="note">${plain(s.personality)}</p>${s.busted ? '' : `<div class="chips">${s.drugs.map((d) => { const p = Economy.supplierPrice(g, s, d), n = Math.min(Math.floor(s.allowance / p), Math.floor(g.resources.cash / p), Economy.freeSpace(g)); return btn(`${d} ${money(p)} <small>${n > 0 ? 'take ' + n : 'none'}</small>`, 'plug', { id: s.id, v: d, n }, { cls: 'sm', off: n > 0 ? '' : 'Not enough cash, room or allowance' }); }).join('')}</div>`}</div>`).join('');
}
function lab(g) {
  if (!Engine.atLab(g)) return ''; const c = Economy.labCapacity(g);
  const r = Object.entries(Economy.RECIPES).filter(([, x]) => Progression.hasPerk(g, x.perk)).map(([p, x]) => { const n = Math.min(c.left, ...Object.entries(x.inputs).map(([d, k]) => Math.floor(Economy.getQty(g, d) / k))); return btn(`${p} <small>${n > 0 ? 'make ' + n : `needs ${Object.keys(x.inputs).join(', ')}`}</small>`, 'cook', { v: p, n }, { cls: 'sm', off: n > 0 ? '' : 'Missing ingredients' }); }).join('');
  return `<h2 class="sec">Back room</h2><p class="note">Room to cut or make ${c.left} more units today. Your own labs, under Cartel, do this at scale.</p>${r ? `<div class="chips">${r}</div>` : ''}`;
}

// ---- City -------------------------------------------------------------------

export function city(g) {
  const c = g.world.currentCity, locs = World.getCityLocations(c), here = g.world.currentLocation, noMove = g.world.moves ? '' : 'No moves left';
  let h = `<header class="ph"><h1>${c}</h1><p>${plain(World.getCityByName(c).description)}</p></header>${subTabs('city', [['places', 'Places'], ['jobs', 'Jobs'], ['contacts', 'People']])}`;
  if (S.sub.city === 'places') {
    h += '<div class="rows">' + locs.map((l) => { const k = World.getLocationLock(g, l), hid = k && k.reason === 'hidden';
      return `<div class="place ${here === l.id ? 'here' : ''} ${k ? 'locked' : ''}"><div><b>${hid ? 'Unknown spot' : plain(l.name)}</b><span>${k ? plain(k.text) : { block: 'Turf', trap: 'Plugs and a back room', club: 'Pays over market', strip: 'Pays over market', docks: 'Plugs, bulk', safehouse: 'Lie low, heal' }[l.type] || l.type}</span></div>${hid ? '' : `<span class="risk" title="Risk ${l.riskLevel} of 5">${'<i></i>'.repeat(Math.min(5, l.riskLevel))}</span>`}${here === l.id ? '<em class="tag">Here</em>' : btn('Go', 'visit', { id: l.id }, { cls: 'sm', off: k ? k.text : noMove })}</div>`; }).join('') + '</div>';
    const cost = Engine.clinicCost(g), loc = Engine.here(g);
    h += `<h2 class="sec">Spend a move</h2><div class="acts">${btn(`Scout the city<small>Find spots, tips or cash</small>`, 'scout', {}, { cls: 'tile', off: noMove })}${btn(`Clinic<small>${cost > 0 ? `Full health for ${money(cost)}` : 'You are in good shape'}</small>`, 'clinic', {}, { cls: 'tile', off: cost <= 0 ? 'Full health' : noMove })}${btn(`Lie low<small>${loc && loc.type === 'safehouse' ? 'Less heat, some health' : 'At a safe house'}</small>`, 'laylow', {}, { cls: 'tile', off: loc && loc.type === 'safehouse' ? noMove : 'Go to a safe house first' })}</div>`;
  } else if (S.sub.city === 'jobs') h += jobs(g);
  else {
    h += NPCs.getContactsInCity(c).map((p) => `<div class="card">${face(p)}<div class="card-h"><b>${plain(p.fullName)}</b><span class="note">${plain(p.role)}</span></div><p>${plain(p.personality)}</p>${btn(Engine.hasMet(g, p.id) ? 'Meet again' : 'Meet', 'meet', { id: p.id }, { cls: 'sm', off: noMove })}</div>`).join('') || empty('Nobody here knows your name yet.');
    const riv = NPCs.getRivalsInCity(g, c); if (riv.length) h += `<h2 class="sec">In town</h2>` + riv.map((r) => `<div class="card rival">${face(r)}<div class="card-h"><b>${plain(r.nickname)}</b><span class="note">${Cartel.CARTELS[r.id].name}</span></div><p>${plain(r.personality)}</p></div>`).join('');
    const nc = NPCs.getAvailableCrew(g, c); h += `<h2 class="sec">Lieutenants</h2><p class="note">Specialists with a gift. ${g.crew.length} of ${Engine.crewSlots(g)} with you. They fight beside you too.</p>` + (nc.map((m) => `<div class="card">${face(m)}<div class="card-h"><b>${plain(m.fullName)}</b><span class="note">${plain(m.role)}, ${money(m.dailyWage)} a day</span></div><p>${plain(m.specialAbility)}</p>${btn(`Bring in for ${money(m.recruitCost)}`, 'recruit', { id: m.id }, { cls: 'sm', off: g.crew.length >= Engine.crewSlots(g) ? 'Raise your rep for another slot' : g.resources.cash < m.recruitCost ? 'Not enough cash' : '' })}</div>`).join('') || empty('None in this city.')) + (g.crew.length ? '<div class="rows">' + g.crew.map((m) => `<div class="place">${face(m, 'sm')}<div><b>${plain(m.nickname || m.fullName)}</b><span>${plain(m.role)}, loyalty ${pct(m.loyalty)}</span></div>${btn('Let go', 'firenpc', { id: m.id }, { cls: 'sm ghost' })}</div>`).join('') + '</div>' : '');
  }
  return h;
}
function jobs(g) {
  const act = Story.getActiveQuests(g), c = g.world.currentCity; let h = '';
  act.forEach((q) => { const st = q.steps[q.currentStep], here = q.cityName === c, T = Story.QUESTS[q.id];
    h += `<div class="card job"><div class="card-h"><b>${plain(q.title)}</b><span class="note">${q.cityName}, step ${q.currentStep + 1} of ${q.steps.length}</span></div><p>${plain(st.description)}</p>${!here ? `<p class="note">Go to ${q.cityName} to work on this.</p>` : Engine.questNeedsChoice(q) ? `<div class="stack">${T.choices.map((x, i) => btn(plain(x.text), 'choose', { id: q.id, n: i }, { cls: 'wide' })).join('')}</div>` : `<div class="chips">${Engine.questApproaches(g, q).map((a) => btn(`${a.label}<small>${a.chance}%${a.fits ? ', good fit' : ''}</small>`, 'work', { id: q.id, v: a.stat }, { cls: `sm ${a.fits ? 'fit' : ''}`, off: g.world.moves ? '' : 'No moves left' })).join('')}</div>`}</div>`; });
  const av = Story.getAvailableQuests(g, c); h += `<h2 class="sec">On offer in ${c}</h2>`;
  return h + (av.map((q) => `<div class="card"><div class="card-h"><b>${plain(q.title)}</b><span class="good">${money(q.rewards.cash || 0)}</span></div><p>${plain(q.description)}</p>${btn('Take the job', 'startjob', { id: q.id }, { cls: 'sm' })}</div>`).join('') || empty('Nothing for you here yet. Jobs open as you level up and move around.'));
}

// ---- Cartel -----------------------------------------------------------------

const role = (s) => Cartel.ROLES[s.role];
const flag = (id) => `<i class="dot" style="--c:${id === 'player' ? '#ffb454' : (Cartel.CARTELS[id] || {}).color || '#777'}"></i>`;
const where = (g, s) => (s.hurt ? `Laid up, ${plural(s.hurt, 'day')}` : s.route ? `${s.route.from} to ${s.route.to}` : s.post ? (() => { const f = Cartel.findDistrict(g, s.post); return `${f.d.name}, ${f.city}`; })() : s.role === 'hauler' ? 'No route' : s.role === 'enforcer' ? 'With you' : 'No post');

export function cartel(g) {
  const f = Cartel.forecast(g), c = g.cartel;
  let h = `<header class="ph"><h1>${esc(c.name)}</h1><p>${plural(Cartel.ownedDistricts(g).length, 'district')}, ${plural(c.roster.length, 'person')}, ${c.wars.won} won and ${c.wars.lost} lost</p></header>
  <dl class="stats"><div><dt>Street tax</dt><dd class="good">${short(Cartel.income(g))}</dd></div><div><dt>Made daily</dt><dd>${short(f.make)}</dd></div><div><dt>Dealers sell</dt><dd>${short(f.sell)}</dd></div><div><dt>Payroll</dt><dd class="bad">${short(f.payroll)}</dd></div></dl>
  ${subTabs('cartel', [['people', 'People'], ['ground', 'Ground'], ['stash', 'Stash'], ['rivals', 'Rivals']])}`;
  return h + { people, ground, stash, rivals }[S.sub.cartel](g);
}
function people(g) {
  const c = g.cartel, cap = Cartel.rosterCap(g), next = Ladder.ARMS[c.arms + 1];
  let h = `<h2 class="sec">Looking for work in ${g.world.currentCity}</h2><div class="hire">` + (Cartel.getRecruits(g).map((s) => `<div class="recruit r-${s.role}">${face(s)}<b>${ic(s.role)}${role(s).name}</b><span>${esc(s.name)}</span><span class="note">Level ${s.lvl}, ${Cartel.TRAITS[s.trait].name.toLowerCase()} <abbr title="${Cartel.TRAITS[s.trait].text}">${Cartel.TRAITS[s.trait].text}</abbr></span><p>${role(s).job}</p>${btn(`Hire ${short(s.fee)}<small>${money(s.wage)} a day</small>`, 'hire', { id: s.id }, { cls: 'sm', off: c.roster.length >= cap ? 'Your crew is full' : g.resources.cash < s.fee ? 'Not enough cash' : '' })}</div>`).join('') || '<p class="note">You hired everyone today. New faces turn up tomorrow, and in every other city.</p>') + '</div>';
  h += `<h2 class="sec">Your people <span class="note">${c.roster.length} of ${cap}</span></h2><div class="rows">`;
  Object.keys(Cartel.ROLES).forEach((r) => c.roster.filter((s) => s.role === r).forEach((s) => {
    h += `<button class="person ${S.open === s.id ? 'open' : ''}" data-a="open" data-v="${s.id}" aria-expanded="${S.open === s.id}">${face(s, 'sm')}<span class="nm"><b>${esc(s.name)}</b><span class="r-${s.role}">${ic(s.role)}${role(s).name} ${s.lvl}</span></span><span class="wh ${s.hurt || (!s.post && !s.route && s.role !== 'enforcer') ? 'warn' : ''}">${where(g, s)}</span>${bar(s.loyalty, 100, 'loyal')}</button>`;
    if (S.open === s.id) h += personCard(g, s);
  }));
  h += `</div><h2 class="sec">Guns</h2><div class="card"><div class="card-h"><b>${Ladder.ARMS[c.arms].name}</b><span class="note">Squad of ${Cartel.maxSquad(g)} plus you</span></div><p>${Ladder.ARMS[c.arms].text}</p>${next ? btn(`${next.name} for ${money(next.cost)}<small>${next.text}</small>`, 'arms', {}, { cls: 'sm', off: g.resources.cash < next.cost ? 'Not enough cash' : '' }) : ''}</div>`;
  return h;
}
function personCard(g, s) {
  const posts = Cartel.ownedDistricts(g).filter((d) => !Cartel.postBlocker(g, s, d.id)), cities = [...new Set(Cartel.ownedDistricts(g).map((d) => d.city))], opt = (l, v) => l.map((x) => `<option ${x === v ? 'selected' : ''}>${x}</option>`).join('');
  const need = { grower: 'grow house', chemist: 'lab' }[s.role];
  return `<div class="ticket"><p>${role(s).job} <b>${role(s).special.name}:</b> ${role(s).special.text}</p><p class="note">${Cartel.TRAITS[s.trait].name}: ${Cartel.TRAITS[s.trait].text}. ${money(s.wage)} a day. Loyalty ${pct(s.loyalty)}. ${s.xp} of ${s.lvl * 60} XP.</p>
  ${s.role === 'hauler' ? (cities.length > 1 ? `<div class="route"><label>From<select id="rf">${opt(cities, s.route ? s.route.from : g.world.currentCity)}</select></label><label>To<select id="rt">${opt(cities, s.route ? s.route.to : cities.find((c) => c !== g.world.currentCity))}</select></label>${btn('Set route', 'route', { id: s.id }, { cls: 'sm primary' })}</div><p class="note">Carries ${Cartel.haulCap(s)} units a day.${s.route ? ` ${pct(Cartel.haulRisk(g, s) * 100)} chance of being hit.` : ''}</p>` : '<p class="note">Hold ground in two cities to run a route. Haulers also make convoys safer.</p>')
    : `<div class="chips">${posts.map((d) => btn(`${d.name}<small>${d.city}</small>`, 'assign', { id: s.id, v: d.id }, { cls: `sm ${s.post === d.id ? 'fit' : ''}` })).join('') || `<p class="note">${need ? `Build a ${need} on ground you hold, then post them here.` : 'Take a district and you can post them there.'}</p>`}</div>`}
  <div class="alt">${s.post || s.route ? btn('Call back', 'assign', { id: s.id, v: '' }, { cls: 'sm' }) : ''}${btn('Let go', 'dismiss', { id: s.id }, { cls: 'sm ghost' })}</div></div>`;
}
function ground(g) {
  const city = S.city && Cartel.districts(g, S.city) ? S.city : g.world.currentCity;
  let h = `<div class="cities">${World.CITIES.map(({ name }) => `<button data-a="city" data-v="${name}" aria-pressed="${name === city}"><span>${name}</span><span class="pips">${Cartel.districts(g, name).map((d) => flag(d.owner)).join('')}</span></button>`).join('')}</div>`;
  h += Cartel.districts(g, city).map((d) => {
    const mine = d.owner === 'player', who = Cartel.posted(g, d.id), G = who.filter((s) => s.role === 'enforcer'), why = Cartel.attackBlocker(g, d.id);
    let b = `<div class="card dist ${mine ? 'mine' : ''}"><div class="card-h">${flag(d.owner)}<b>${d.name}</b>${d.stronghold ? '<em class="tag">Stronghold</em>' : ''}<span class="note">${mine ? `${money(d.income)} a day` : Cartel.foeName(d.owner)}</span></div>`;
    if (!mine) { const sq = Cartel.getAvailableFighters(g, city).sort((a, b) => b.lvl - a.lvl).slice(0, Cartel.maxSquad(g)).map((s) => s.id); return b + `<p class="note">Strength ${d.power}. Worth ${money(d.income)} a day.${city === g.world.currentCity ? ` With your best people: <b>${Cartel.estimate(g, d.power, sq).toLowerCase()}</b>.` : ''}</p>${btn('Take it', 'attack', { id: d.id }, { cls: 'sm primary', off: why || (g.world.moves ? '' : 'No moves left') })}${why ? `<span class="note">${why}</span>` : ''}</div>`; }
    b += `<p class="note">${who.length ? who.map((s) => `${esc(s.name)}, ${role(s).name.toLowerCase()}`).join('. ') + '.' : 'Nobody posted here.'}${G.length ? '' : ' No guards.'}</p>`;
    if (d.site) {
      const T = Cartel.SITES[d.site], m = who.find((s) => s.role === T.role);
      b += `<div class="site"><b>${T.name}, level ${d.siteLvl}</b><label>Making<select data-c="product" data-id="${d.id}">${Object.keys(T.products).map((p) => { const w = Cartel.productBlocker(g, d, p); return `<option ${p === d.product ? 'selected' : ''} ${w ? 'disabled' : ''} value="${p}">${p}${w ? ` (${T.products[p].perk && d.siteLvl >= 3 ? 'perk' : 'level ' + T.products[p].lvl})` : ''}</option>`; }).join('')}</select></label>${d.siteLvl < Cartel.SITE_MAX ? btn(`Upgrade ${short(Cartel.siteUpgradeCost(d))}`, 'upsite', { id: d.id }, { cls: 'sm', off: g.resources.cash < Cartel.siteUpgradeCost(d) ? 'Not enough cash' : '' }) : ''}</div><p class="note">${m ? `${Cartel.outputOf(m, d)} ${d.product} a day for ${money(Cartel.supplyCost(m, d))} in supplies.` : `Idle until you post a ${T.role} here.`}</p>`;
    } else b += `<div class="chips">${Object.entries(Cartel.SITES).map(([k, T]) => btn(`${T.name} ${short(T.cost)}<small>Needs a ${T.role}</small>`, 'build', { id: d.id, v: k }, { cls: 'sm', off: g.resources.cash < T.cost ? 'Not enough cash' : '' })).join('')}</div>`;
    return b + '</div>';
  }).join('');
  return h + (Cartel.isPlaza(g, city) ? `<p class="flag good">You hold all of ${city}. Dealers here sell 25% more.</p>` : '');
}
function stash(g) {
  const c = g.world.currentCity, cities = Object.keys(g.cartel.districts).filter((x) => Cartel.stashCap(g, x)).sort((a, b) => (b === c) - (a === c));
  if (!cities.length) return empty('Hold a district and your people can keep product there. Growers and chemists fill the stash, dealers sell from it, haulers move it.');
  return cities.map((x) => { const st = Cartel.stashOf(g, x), l = Object.keys(st); return `<div class="card"><div class="card-h"><b>${x}</b><span class="note">${Cartel.stashUsed(g, x)} of ${Cartel.stashCap(g, x)}</span></div>${bar(Cartel.stashUsed(g, x), Cartel.stashCap(g, x))}<div class="rows">${l.map((d) => `<div class="place"><div><b>${st[d].qty} ${d}</b><span>${pct(st[d].quality)} pure</span></div>${x === c ? btn('Pick up', 'collect', { v: d, n: st[d].qty }, { cls: 'sm', off: Economy.freeSpace(g) ? '' : 'Your pockets are full' }) : ''}</div>`).join('') || '<p class="note">Empty.</p>'}</div>${x === c && own(g).length ? `<div class="chips">${own(g).map((d) => btn(`Store ${Economy.getQty(g, d)} ${d}`, 'store', { v: d, n: Economy.getQty(g, d) }, { cls: 'sm' })).join('')}</div>` : ''}</div>`; }).join('');
}
function rivals(g) {
  return Object.entries(Cartel.CARTELS).map(([id, r]) => { const R = NPCs.RIVALS[id], live = Cartel.alive(g, id), n = Cartel.districtsHeldBy(g, id), sh = Cartel.strongholdsOf(g, id); return `<div class="card rival ${live ? '' : 'dead'}"><div class="card-h">${flag(id)}<b>${r.name}</b><span class="note">${live ? `${plural(n, 'district')}` : 'Finished'}</span></div><p>${plain(R.nickname)}. ${plain(R.personality)}</p><p class="note">${live ? `${plural(sh, 'stronghold')} left: ${r.cities.join(', ')}. Take them all to end this cartel.` : 'What they held is weaker now.'}</p></div>`; }).join('')
    + (g.cartel.fallen.length ? `<h2 class="sec">The fallen</h2><div class="rows">${g.cartel.fallen.slice(-8).reverse().map((s) => `<div class="place"><div><b>${esc(s.name)}</b><span>${Cartel.ROLES[s.role].name}, ${s.where}, day ${s.day}</span></div></div>`).join('')}</div>` : '');
}

// ---- Trade ladder -------------------------------------------------------------

export function trade(g) {
  const c = g.cartel, R = Ladder.RANKS, req = Ladder.requirements(g), noMove = g.world.moves ? '' : 'No moves left';
  let h = `<header class="ph"><h1>${R[c.rank].name}</h1><p>${R[c.rank].text}</p></header><ol class="ladder">${R.map((r, i) => `<li class="${i < c.rank ? 'past' : i === c.rank ? 'now' : ''}"><i></i><span>${r.name}</span></li>`).join('')}</ol>`;
  if (req.length) h += `<div class="card climb"><div class="card-h"><b>To make ${R[c.rank + 1].name}</b></div>${req.map((r) => `<div class="req ${r.done ? 'done' : ''}"><span>${r.text}</span><span>${r.cash ? `${short(r.have)} of ${short(r.need)}` : `${r.have} of ${r.need}`}</span>${bar(r.have, r.need)}</div>`).join('')}</div>`;
  h += `<h2 class="sec">Street</h2><p class="note">Hand to hand. ${pct(42)} over market, one move, a little heat. Someone may object.</p><div class="chips">${own(g).map((d) => btn(`${d}<small>${Math.min(Economy.getQty(g, d), Ladder.cornerCap(g, d))} at ${money(Ladder.cornerPrice(g, d))}</small>`, 'corner', { v: d }, { cls: 'sm', off: noMove })).join('') || empty('Carry something to sell it on the corner.')}</div>`;
  h += `<h2 class="sec">Street dealers ${c.rank < 1 ? ic('lock') : ''}</h2>`;
  if (c.rank < 1) h += '<p class="note">Distributors front product to independent dealers, get 8% over market with no limit on price impact, and are paid a day or two later. Usually.</p>';
  else {
    h += Ladder.getAccounts(g).map((a) => `<div class="card">${face(a)}<div class="card-h"><b>${a.name}</b><span class="note">${a.trust ? `Trust ${a.trust} of 6, ` : ''}takes up to ${short(Ladder.creditLine(a))}</span></div>${a.short ? `<p class="bad">Owes ${money(a.owes)} and is not picking up.</p><div class="chips">${btn('Collect in person', 'collectdebt', { id: a.id }, { cls: 'sm primary', off: noMove })}${btn('Write it off', 'forgive', { id: a.id }, { cls: 'sm ghost' })}</div>` : a.owes ? `<p class="note">Holding ${a.held}. ${money(a.owes)} due day ${a.due}.</p>` : `<div class="chips">${own(g).map((d) => { const n = Math.min(Economy.getQty(g, d), Math.max(1, Math.floor(Ladder.creditLine(a) / Ladder.dealerPrice(g, d)))); return btn(`Front ${n} ${d}<small>${money(n * Ladder.dealerPrice(g, d))} back</small>`, 'front', { id: a.id, v: d, n }, { cls: 'sm' }); }).join('') || '<p class="note">You have nothing on you to front.</p>'}</div>`}</div>`).join('');
    const out = c.accounts.filter((a) => a.owes && a.city !== g.world.currentCity); if (out.length) h += `<p class="note">Elsewhere: ${out.map((a) => `${a.name} in ${a.city} owes ${money(a.owes)}${a.short ? ', late' : ''}`).join('. ')}.</p>`;
  }
  h += `<h2 class="sec">Wholesale ${c.rank < 2 ? ic('lock') : ''}</h2>`;
  if (c.rank < 2) return h + '<p class="note">Wholesalers buy lots at a third off, fill contracts from their stashes and guard the convoy themselves.</p>';
  const b = Ladder.getBoard(g);
  h += `<div class="rows">${b.buy.map((l) => `<div class="place"><div><b>${l.qty} ${l.drug}</b><span>${money(l.unit)} each, ${pct(l.quality)} pure, market ${money(Economy.quoteMid(g, l.drug, l.city, true))}</span></div>${btn(`Buy ${short(l.qty * l.unit)}`, 'buylot', { id: l.id }, { cls: 'sm', off: g.resources.cash < l.qty * l.unit ? 'Not enough cash' : '' })}</div>`).join('') || empty('No lots left here today.')}</div><h3 class="sec">Contracts</h3><div class="rows">${b.sell.map((l) => { const src = Ladder.sources(g, l); return `<div class="place"><div><b>${l.qty} ${l.drug} to ${l.city}</b><span>${money(l.unit)} each, ${short(l.qty * l.unit)}, until day ${l.expires}</span></div>${src.length ? src.slice(0, 2).map((s) => btn(`Send from ${s}<small>${s === l.city ? 'No risk' : pct(Ladder.convoyRisk(g, l, s) * 100) + ' ambush'}</small>`, 'convoy', { id: l.id, v: s }, { cls: 'sm primary' })).join('') : '<span class="note">No stash holds enough</span>'}</div>`; }).join('')}</div>`;
  return h;
}

// ---- Travel ---------------------------------------------------------------------

const GEO = { Miami: [-80.2, 25.8], 'New York': [-74, 40.7], 'Los Angeles': [-118.2, 34], Chicago: [-87.6, 41.9], Houston: [-95.4, 29.8], Detroit: [-83, 42.3], Atlanta: [-84.4, 33.7], Philadelphia: [-75.2, 39.9], 'Las Vegas': [-115.1, 36.2], Seattle: [-122.3, 47.6], Denver: [-105, 39.7], Phoenix: [-112.1, 33.4] };
const OUTLINE = [[-124.700, 48.400], [-123, 48.300], [-122.800, 49], [-95.200, 49], [-94.600, 48.700], [-89.600, 48], [-92, 46.700], [-88, 47.400], [-84.600, 46.500], [-84.800, 45.800], [-87.700, 43.500], [-87.400, 41.700], [-86.300, 42.500], [-85.500, 45.100], [-83.400, 45.100], [-82.500, 43], [-83.200, 41.800], [-79, 42.800], [-79, 43.300], [-76.200, 43.600], [-75, 45], [-71.400, 45], [-70.300, 46.200], [-69.200, 47.400], [-67.800, 47], [-67, 44.800], [-70.200, 43.500], [-70.700, 42], [-70, 41.700], [-73.900, 40.600], [-75.200, 38.700], [-76, 37], [-75.700, 35.300], [-78, 33.900], [-81, 32], [-81.300, 30], [-80, 26.800], [-80.500, 25.200], [-81.800, 26.200], [-82.800, 28], [-84, 30], [-86, 30.400], [-89.500, 30.300], [-89.300, 29.200], [-91.500, 29.500], [-94, 29.700], [-97, 28], [-97.300, 26], [-99.200, 26.500], [-101.500, 29.800], [-103, 29], [-104.700, 30], [-106.500, 31.800], [-108.200, 31.400], [-111, 31.400], [-114.700, 32.600], [-117.200, 32.600], [-118.500, 34], [-120.600, 34.600], [-122.500, 37.500], [-124.300, 40.300], [-124, 44], [-124, 46.300]];
const xy = ([lo, la]) => [((lo + 125.500) * 9.200).toFixed(1), ((49.900 - la) * 12).toFixed(1)];
export function travel(g) {
  const here = g.world.currentCity, sel = S.city && S.city !== here ? S.city : null;
  let h = `<header class="ph"><h1>Travel</h1><p>${g.travelBlocked > 0 ? 'Every road out is closed until the storm passes.' : 'A trip takes the rest of this part of the day.'}</p></header><div class="map"><svg viewBox="0 0 580 300" role="group" aria-label="Map of the United States"><polygon points="${OUTLINE.map((p) => xy(p).join(',')).join(' ')}"/>${sel ? `<line x1="${xy(GEO[here])[0]}" y1="${xy(GEO[here])[1]}" x2="${xy(GEO[sel])[0]}" y2="${xy(GEO[sel])[1]}"/>` : ''}${World.CITIES.map(({ name: n }) => { const [x, y] = xy(GEO[n]), m = Cartel.districts(g, n).filter((d) => d.owner === 'player').length, left = n === 'Chicago' ? '' : 'e'; const dy = { Philadelphia: 14, 'New York': -2, 'Los Angeles': 31, Phoenix: 3 }[n] || 4;
    return `<g class="pin ${n === here ? 'here' : ''} ${n === sel ? 'sel' : ''}" data-a="city" data-v="${n}" tabindex="0" role="button" aria-label="${n}${n === here ? ', you are here' : ''}"><circle class="hit" cx="${x}" cy="${y}" r="15"/><circle cx="${x}" cy="${y}" r="${4 + m * 1.500}" class="${m ? 'mine' : ''}"/><text x="${+x + (left ? 10 : -10)}" y="${+y + dy}" text-anchor="${left ? 'start' : 'end'}">${n}</text></g>`; }).join('')}</svg></div>`;
  if (!sel) return h + `<p class="hint">Pick a city to see its last known prices, or to pay a scout before you drive.</p>`;
  const I = g.intel[sel], heat = g.heat.cities[sel] || 0, R = Engine.scoutReport(g, sel), rep = R && (!I || I.day <= R.day) ? R : null, cost = Engine.scoutCost(g);
  const age = R && (R.age === 0 ? 'just in' : R.age < 3 ? `${R.age === 1 ? 'one part' : 'two parts'} of a day old` : `${plural(Math.floor(R.age / 3), 'day')} old`);
  h += `<div class="card"><div class="card-h"><b>${sel}</b><span class="note">Heat ${pct(heat)}${I ? `, prices from day ${I.day}` : ''}</span></div><div class="go2">${btn(`Drive to ${sel}`, 'go', { v: sel }, { cls: 'primary', off: g.travelBlocked > 0 ? 'Roads are closed' : '' })}${btn(`${R ? 'Scout again' : 'Scout first'}<small>${money(cost)}, no move used</small>`, 'scoutcity', { v: sel }, { off: R && R.age === 0 ? 'The report is up to date' : g.resources.cash < cost ? 'Not enough cash' : '' })}</div>`;
  if (R) h += `<div class="report ${R.stale ? 'stale' : ''}"><p><b>Scout's report</b><span class="note">${age}${R.stale ? ', the market has moved on' : ''}</span></p>${R.event ? `<p class="flag">${plain(R.event)}</p>` : ''}${R.news.length ? `<ul class="news">${R.news.map((n) => `<li class="${n.up ? 'up' : 'dn'}">${esc(n.text)}</li>`).join('')}</ul>` : '<p class="note">Nothing unusual on the street.</p>'}<p class="note">${R.heat > 60 ? 'Police are everywhere.' : R.heat > 25 ? 'Police are paying attention.' : 'Police are quiet.'}</p>${R.plugs.map((p) => `<p class="note"><b>${plain(p.name)}</b> ${p.busted ? 'is locked up' : `is selling ${p.drugs.join(', ')}`}</p>`).join('')}</div>`;
  if (!I) return h + '<p class="note">You have no price information for this city. Pay a scout, or wait for a tip.</p></div>';
  const l = Economy.DRUG_NAMES.filter((d) => I.prices[d] && (!Economy.DRUGS[d].crafted || Economy.getQty(g, d))).map((d) => ({ d, a: g.prices[d], b: I.prices[d], r: I.prices[d] / g.prices[d] - 1, q: Economy.getQty(g, d), s: rep && !rep.stale && rep.state[d] })).sort((x, y) => (y.q > 0) - (x.q > 0) || y.r - x.r);
  const mark = (s) => { const t = s && [LEVEL[s.level], s.next > 0 ? 'rising' : s.next < 0 ? 'falling' : s.mood === 'wild' ? 'volatile' : ''].filter(Boolean).join(', '); return t ? `<small class="lv ${s.level}">${t[0].toUpperCase() + t.slice(1)}</small>` : ''; };
  return h + `<div class="rows cmp"><div class="row head"><span>Product</span><span>Here</span><span>There</span><span>Gap</span></div>${l.map((x) => `<div class="row ${x.q ? 'have' : ''}"><span class="nm"><span><span>${x.d}${x.q ? ` <b>${x.q}</b>` : ''}</span>${mark(x.s)}</span></span><span>${money(x.a)}</span><span>${money(x.b)}</span><span class="${x.r > 0 ? 'good' : 'bad'}">${x.r > 0 ? '+' : ''}${pct(x.r * 100)}</span></div>`).join('')}</div><p class="note">Prices shift by the time you arrive.</p></div>`;
}

// ---- Money ------------------------------------------------------------------------

export function moneyTab(g) {
  const r = g.resources, q = Economy.quietDepositLimit(g), c = g.world.currentCity, sh = g.safeHouses[c];
  const line = (id, ph, acts) => `<div class="pay"><input type="number" id="${id}" min="0" placeholder="${ph}" aria-label="${ph}" inputmode="numeric">${acts}</div>`;
  return `<header class="ph"><h1>Money</h1><p>Net worth ${money(Core.calculateNetWorth(g))}</p></header>
  <h2 class="sec">Viktor</h2><div class="card">${face('viktor')}<div class="card-h"><b class="${r.debt ? 'bad' : 'good'}">${r.debt ? money(r.debt) : 'Paid in full'}</b><span class="note">${r.debt ? `${pct(r.debtInterestRate * 100)} a day, up to ${short(Economy.MAX_DEBT)}` : ''}</span></div>${line('debt', 'Amount', btn('Repay', 'repay', {}, { cls: 'sm primary', off: r.debt ? '' : 'Nothing owed' }) + btn('Repay all', 'repayall', {}, { cls: 'sm', off: r.debt && r.cash ? '' : 'Nothing to pay' }) + btn('Borrow', 'borrow', {}, { cls: 'sm ghost' }))}</div>
  <h2 class="sec">Bank</h2><div class="card"><div class="card-h"><b>${money(r.bank)}</b><span class="note">${money(q.left)} more today without questions</span></div><p class="note">Banked money survives muggings and arrests. Deposits over the quiet limit raise federal heat.</p>${line('bank', 'Amount', btn('Deposit', 'deposit', {}, { cls: 'sm primary' }) + btn('Quiet limit', 'depositq', {}, { cls: 'sm', off: q.left && r.cash ? '' : 'Nothing to deposit' }) + btn('Withdraw', 'withdraw', {}, { cls: 'sm' }))}</div>
  <h2 class="sec">Safe house in ${c}</h2><div class="card">${sh ? `<div class="card-h"><b>${money(sh.cash || 0)}</b><span class="note">Hidden here</span></div>${line('safe', 'Amount', btn('Hide', 'hide', {}, { cls: 'sm primary' }) + btn('Take', 'unhide', {}, { cls: 'sm' }))}` : `<p class="note">Lying low here works better, and cash you hide is out of reach.</p>${btn(`Buy for ${money(World.getCityByName(c).safeHousePrice)}`, 'safehouse', {}, { cls: 'sm', off: r.cash < World.getCityByName(c).safeHousePrice ? 'Not enough cash' : '' })}`}</div>
  <h2 class="sec">Fronts</h2><p class="note">Legal income, banked every morning, and a higher quiet deposit limit.</p>${Object.entries(World.BUSINESS_TYPES).map(([id, b]) => { const has = g.businesses.some((x) => x.city === c && x.type === id); return `<div class="card"><div class="card-h"><b>${b.name}</b><span class="note">${money(b.income)} a day, washes ${short(b.launderPerDay)}</span></div>${has ? '<em class="tag">Yours</em>' : btn(`Open in ${c} for ${money(b.cost)}`, 'business', { v: id }, { cls: 'sm', off: r.cash < b.cost ? 'Not enough cash' : '' })}</div>`; }).join('')}`;
}

// ---- You --------------------------------------------------------------------------

const STAT = { charisma: ['Charisma', 'Better prices, bigger corner sales'], stealth: ['Stealth', 'Getting away'], intimidation: ['Intimidation', 'You hit harder'], streetSmarts: ['Street smarts', 'Scouting, bluffing'], stamina: ['Stamina', 'Health, a fourth move at 10'] };
export function you(g) {
  const c = g.character, p = Progression.getReputationProgress(g), tier = Progression.getReputationTier(g), need = Core.xpForLevel(c.level + 1);
  let h = `<header class="ph"><h1>${esc(c.name)}</h1><p>${plain(tier.name)}, level ${c.level}${g.prestige ? `, run ${g.prestige + 1}` : ''}</p></header><dl class="stats"><div><dt>XP</dt><dd>${c.xp}<i>/${need}</i></dd></div><div><dt>Rep</dt><dd>${Math.round(g.reputation)}<i>${p.nextThreshold ? '/' + p.nextThreshold : ''}</i></dd></div><div><dt>Karma</dt><dd>${c.karma}</dd></div><div><dt>Federal heat</dt><dd class="${g.heat.federal > 60 ? 'bad' : ''}">${pct(g.heat.federal)}</dd></div></dl>${subTabs('you', [['skills', `Skills${c.statPoints || g.progression.skillPoints ? ' <i class="pip"></i>' : ''}`], ['gear', 'Gear'], ['record', 'Record'], ['settings', 'Settings']])}`;
  if (S.sub.you === 'skills') {
    h += `<h2 class="sec">Stats ${c.statPoints ? `<span class="note">${plural(c.statPoints, 'point')} to spend</span>` : ''}</h2><div class="rows">${Object.entries(STAT).map(([k, [n, t]]) => `<div class="place"><div><b>${n} ${c.stats[k]}</b><span>${t}</span></div>${c.statPoints ? btn('+1', 'stat', { v: k }, { cls: 'sm primary' }) : ''}</div>`).join('')}</div>`;
    h += Object.values(Progression.getSkillTree(g)).map((b) => `<h2 class="sec">${b.name} ${g.progression.skillPoints ? `<span class="note">${plural(g.progression.skillPoints, 'skill point')}</span>` : ''}</h2><div class="rows">${b.perks.map((k, i) => { const has = Progression.hasPerk(g, k.id), prev = i === 0 || Progression.hasPerk(g, b.perks[i - 1].id); return `<div class="place ${has ? 'here' : prev ? '' : 'locked'}"><div><b>${plain(k.name)}</b><span>${plain(k.description)}</span></div>${has ? ic('check') : btn(`${k.cost} pt`, 'perk', { v: b.id, n: i }, { cls: 'sm', off: !prev ? 'Learn the one above first' : g.progression.skillPoints < k.cost ? 'Not enough points' : '' })}</div>`; }).join('')}</div>`).join('');
  } else if (S.sub.you === 'gear') {
    const eq = Combat.getEquippedWeapon(g);
    h += `<h2 class="sec">Weapons</h2><div class="rows">${Combat.WEAPONS.map((w) => { const has = w.id === 'fists' || g.inventory.weapons.some((x) => x.id === w.id); return w.id === 'fists' ? '' : `<div class="place ${eq.id === w.id ? 'here' : ''}"><div><b>${w.name}</b><span>Damage ${w.damage}</span></div>${eq.id === w.id ? '<em class="tag">In hand</em>' : has ? btn('Carry', 'equip', { id: w.id }, { cls: 'sm' }) : btn(money(w.cost), 'weapon', { id: w.id }, { cls: 'sm', off: g.resources.cash < w.cost ? 'Not enough cash' : '' })}</div>`; }).join('')}</div><h2 class="sec">Gear</h2><div class="rows">${Combat.GEAR.map((w) => { const has = g.inventory.gear.some((x) => x.id === w.id); return `<div class="place ${has ? 'here' : ''}"><div><b>${w.name}</b><span>${plain(w.description || [w.defenseBonus && `Armour ${w.defenseBonus}`, w.stealthBonus && `Stealth +${w.stealthBonus}`, w.runBonus && `Escape +${w.runBonus}`].filter(Boolean).join(', ') || { scanner: 'Shows the chance of being stopped', burner_phone: 'More price tips', fake_id: 'Fewer police stops' }[w.id] || '')}</span></div>${has ? ic('check') : btn(money(w.cost), 'gear', { id: w.id }, { cls: 'sm', off: g.resources.cash < w.cost ? 'Not enough cash' : '' })}</div>`; }).join('')}</div><h2 class="sec">Upgrades</h2><div class="rows">${Progression.getUpgradeShop(g).map((u) => `<div class="place ${u.owned ? 'here' : ''}"><div><b>${plain(u.name)}</b><span>${plain(u.description)}</span></div>${u.owned ? ic('check') : btn(money(u.cost), 'upgrade', { id: u.id }, { cls: 'sm', off: !u.prereqMet ? 'Needs the one before it' : g.resources.cash < u.cost ? 'Not enough cash' : '' })}</div>`).join('')}</div>`;
  } else if (S.sub.you === 'record') {
    const s = g.stats, a = Progression.getAchievements(g);
    h += `<dl class="list">${[['Units sold', s.totalSold], ['Profit', money(s.profitMade)], ['Sold by dealers', money(s.cartelSales || 0)], ['Battles won', s.battlesWon || 0], ['Jobs done', s.questsCompleted || 0], ['Cities seen', s.citiesVisited.length]].map(([k, v]) => `<div><dt>${k}</dt><dd>${typeof v === 'number' ? v.toLocaleString() : v}</dd></div>`).join('')}</dl><h2 class="sec">Achievements <span class="note">${a.filter((x) => x.unlocked).length} of ${a.length}</span></h2><div class="rows">${a.sort((x, y) => y.unlocked - x.unlocked).map((x) => `<div class="place ${x.unlocked ? 'here' : 'locked'}"><div><b>${plain(x.name)}</b><span>${plain(x.description)}</span></div>${x.unlocked ? ic('check') : ''}</div>`).join('')}</div>`;
  } else {
    const q = localStorage.getItem('streetEmpire_quality') || 'auto', tog = (k, n) => `<div class="place"><div><b>${n}</b></div><button class="switch" role="switch" aria-checked="${g.settings[k] !== false}" aria-label="${n}" data-a="toggle" data-v="${k}"><i></i></button></div>`;
    h += `<div class="rows">${tog('musicOn', 'Music')}${tog('sfxOn', 'Sound effects')}<div class="place"><div><b>Graphics</b><span>${S.scene ? 'Automatic adjusts itself to keep things smooth' : 'This browser could not start 3D graphics'}</span></div><select data-c="quality" aria-label="Graphics">${['auto', 'low', 'medium', 'high'].map((x) => `<option value="${x}" ${x === q ? 'selected' : ''}>${x[0].toUpperCase() + x.slice(1)}</option>`).join('')}</select></div></div><h2 class="sec">This run</h2><div class="acts">${btn(`Retire<small>${g.resources.debt ? 'Clear your debt first' : 'Walk away and take your score'}</small>`, 'retire', {}, { cls: 'tile', off: g.resources.debt ? 'Clear your debt first' : '' })}${btn('Main menu<small>Your game is saved</small>', 'menu', {}, { cls: 'tile' })}</div><p class="note keys"><kbd>1</kbd> to <kbd>7</kbd> switch tabs. <kbd>N</kbd> moves the clock on. <kbd>P</kbd> opens the phone.</p>`;
  }
  return h;
}
export const TABS = [['market', 'Market', market], ['city', 'City', city], ['cartel', 'Cartel', cartel], ['trade', 'Trade', trade], ['travel', 'Travel', travel], ['money', 'Money', moneyTab], ['you', 'You', you]];
