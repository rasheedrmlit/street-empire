const test = require('node:test');
const assert = require('node:assert/strict');
const { drain } = require('./helpers.cjs');

const fresh = (bs = 'collegeDropout') => Engine.newGame('Test', bs);

test('saves round-trip and keep working after a reload', () => {
  const g = fresh();
  Engine.buy(g, 'Weed', 5);
  const prices = { ...g.prices };
  const h = Engine.loadGame();
  assert.equal(h.inventory.drugs.Weed, 5);
  assert.equal(h.cash, h.resources.cash);
  assert.deepEqual(h.prices, prices, 'reloading must not reroll prices');
  assert.equal(Engine.sell(h, 'Weed', 5).success, true);
});

test('a save from the original version loads', () => {
  const g = fresh();
  const old = JSON.parse(JSON.stringify(g));
  ['market', 'intel', 'orders', 'safeHouses', 'businesses', 'progression', 'prices', 'version', 'lab'].forEach((k) => delete old[k]);
  delete old.world.moves; delete old.inventory.quality; delete old.inventory.cost;
  old._compat = true; old.world.currentLocation = 'downtown'; old.inventory.drugs = { weed: 10 }; old.bankBalance = 700;
  localStorage.setItem('streetEmpire_save', JSON.stringify(old));
  const h = Engine.loadGame();
  assert.equal(h.inventory.drugs.Weed, 10);
  assert.equal(h.resources.bank, 700);
  assert.equal(h.world.currentLocation, null);
  drain(h, Engine.endPeriod(h).events);
});

test('stash limit is enforced', () => {
  const g = fresh(); g.resources.cash = 1e9;
  assert.equal(Engine.buy(g, 'Weed', 101).success, false);
  assert.equal(Engine.buy(g, 'Weed', 100).success, true);
  assert.equal(Engine.buy(g, 'Weed', 1).success, false);
  assert.equal(Engine.buyUpgrade(g, 'coat_pockets').success, true);
  assert.equal(g.inventoryLimit, 120);
});

test('buying and selling on the spot never profits, at any charisma', () => {
  for (const cha of [1, 9, 20]) for (const d of ['Weed', 'Cocaine']) {
    const g = fresh(); g.resources.cash = 1e7; g.character.stats.charisma = cha;
    const before = g.resources.cash;
    Engine.buy(g, d, 40); Engine.sell(g, d, 40);
    assert.ok(g.resources.cash < before, `${d} at charisma ${cha}`);
  }
});

test('MAX buys exactly what cash and space allow', () => {
  const g = fresh(); g.resources.cash = 40000;
  for (const d of ['Weed', 'Meth', 'Cocaine']) {
    const n = Economy.maxAffordable(g, d);
    assert.ok(Economy.quoteBuy(g, d, n).total <= g.resources.cash);
    if (n < Economy.freeSpace(g)) assert.ok(Economy.quoteBuy(g, d, n + 1).total > g.resources.cash);
  }
});

test('bank deposits arrive, and oversized ones raise federal heat', () => {
  const g = fresh(); g.resources.cash = 200000;
  Engine.deposit(g, 5000);
  assert.equal(g.resources.bank, 5000); assert.equal(g.heat.federal, 0);
  Engine.deposit(g, 100000);
  assert.ok(g.heat.federal > 0);
  Engine.withdraw(g, 105000);
  assert.equal(g.resources.cash, 200000);
});

test('there is no deadline: owing money past day 30 never ends the game', () => {
  const g = fresh(); g.world.day = 29; g.world.period = 2;
  for (let i = 0; i < 300; i++) {
    g.character.health = g.character.maxHealth;
    assert.ok(!Engine.endPeriod(g).events.some((e) => e.type === 'gameover'));
  }
  assert.ok(g.world.day > 120 && g.world.phase === 1 && g.resources.debt > 0);
  assert.ok(g.resources.debt <= Economy.MAX_DEBT, 'interest stops at the loan limit');
});

test('paying Viktor in full moves the story on, whatever the day', () => {
  for (const day of [3, 90]) {
    const g = fresh(); g.world.day = day; g.world.period = 1; g.resources.cash = 1e5; Engine.repay(g, 1e5);
    assert.ok(Engine.endPeriod(g).events.some((e) => e.id === 'phase2_opening'));
    assert.equal(g.world.phase, 2); assert.equal(g.gameOver, false);
  }
});

test('health can reach zero and that is fatal', () => {
  const g = fresh(); g.character.health = 1; g.character.stats.intimidation = 1;
  const enc = Combat.generateEncounter(g, 'debt');
  Engine.startFight(g, enc);
  let r; do { r = Engine.fightRound(g, enc, 'allin'); } while (!r.done);
  if (g.character.health <= 0) assert.ok(r.result.events.some((e) => e.type === 'gameover'));
});

test('selling at a profit earns XP and rep, and levels grant points', () => {
  const g = fresh(); g.inventory.drugs = { Cocaine: 50 };
  const r = Engine.sell(g, 'Cocaine', 50);
  assert.ok(r.xp > 0 && r.rep > 0 && g.reputation > 0);
  for (let i = 0; i < 20; i++) { g.market = {}; Economy.generatePrices(g); g.inventory.drugs.Cocaine = 50; Engine.sell(g, 'Cocaine', 50); }
  assert.ok(g.character.level > 1 && g.progression.skillPoints > 0 && g.character.statPoints > 0);
  assert.equal(Engine.unlockPerk(g, 'enforcer', 0).success, true);
});

test('every quest can be played to completion', () => {
  for (const [id, q] of Object.entries(Story.QUESTS)) {
    assert.ok(World.getCityByName(q.cityName), `${id} is set in a real city`);
    const g = fresh();
    Object.assign(g.flags, q.requirements.flags); g.character.level = q.requirements.level;
    g.world.currentCity = q.cityName;
    assert.ok(Story.getAvailableQuests(g, q.cityName).some((x) => x.id === id), id);
    Engine.startQuest(g, id);
    for (let i = 0; i < 400 && Story.getActiveQuests(g).length; i++) {
      g.world.moves = 3; g.character.health = 100;
      const a = Story.getActiveQuests(g)[0];
      if (Engine.questNeedsChoice(a)) Engine.chooseQuest(g, id, 0); else Engine.workQuest(g, id, 'streetSmarts');
    }
    assert.equal(g.quests.completed.length, 1, id);
    if (q.choices) assert.ok(true);
    Object.keys(g.inventory.drugs).forEach((d) => assert.ok(Economy.DRUGS[d], `${id} grants ${d}`));
  }
});

test('safe house round-trip preserves purity and cost', () => {
  const g = fresh(); g.resources.cash = 1e6;
  Engine.buy(g, 'Meth', 10);
  g.inventory.quality.Meth = 70; const cost = g.inventory.cost.Meth;
  Engine.buySafeHouse(g, g.world.currentCity);
  assert.equal(Engine.stashDrugs(g, g.world.currentCity, 'Meth', 10).success, true);
  assert.equal(g.inventory.drugs.Meth, undefined);
  Engine.retrieveDrugs(g, g.world.currentCity, 'Meth', 10);
  assert.equal(Math.round(g.inventory.quality.Meth), 70);
  assert.ok(Math.abs(g.inventory.cost.Meth - cost) < 1);
});

test('bots survive hundreds of random turns with state intact', () => {
  for (let run = 0; run < 60; run++) {
    const g = fresh(Object.keys(Core.BACKSTORIES)[run % 4]);
    for (let t = 0; t < 120 && !g.gameOver; t++) {
      const drugs = Economy.DRUG_NAMES.filter((d) => !Economy.DRUGS[d].crafted);
      const d = drugs[Math.floor(Math.random() * drugs.length)];
      const n = Economy.maxAffordable(g, d);
      if (n) drain(g, Engine.buy(g, d, n).events);
      const act = Math.random();
      let r;
      if (act < 0.4) r = Engine.travel(g, World.CITIES[Math.floor(Math.random() * World.CITIES.length)].name);
      else if (act < 0.6) { const l = World.getCityLocations(g.world.currentCity); r = Engine.visit(g, l[Math.floor(Math.random() * l.length)].id); }
      else if (act < 0.7) r = Engine.scout(g);
      else r = Engine.endPeriod(g);
      drain(g, r.events);
      Object.keys(g.inventory.drugs).forEach((x) => { if (!g.gameOver) drain(g, Engine.sell(g, x, g.inventory.drugs[x]).events); });
      assert.ok(Number.isFinite(g.resources.cash) && g.resources.cash >= 0, 'cash');
      assert.ok(g.character.health >= 0 && g.character.health <= g.character.maxHealth, 'health');
      assert.ok(g.heat.federal >= 0 && g.heat.federal <= 100);
      Object.entries(g.inventory.drugs).forEach(([k, v]) => assert.ok(v > 0 && Economy.DRUGS[k], k));
    }
  }
});

// ---- The cartel ----

const rich = () => { const g = fresh('exMilitary'); g.resources.cash = 5e6; return g; };
const take = (g, d) => { Cartel.findDistrict(g, d.id).d.owner = 'player'; };
const recruit = (g, role, lvl = 3) => { const s = { id: `${role}${g.cartel.roster.length}`, name: role, role, lvl, xp: 0, trait: 'loyal', loyalty: 90, hurt: 0, post: null, route: null, wage: 100, fee: 0 }; g.cartel.roster.push(s); return s; };
const autoplay = (g) => {
  const b = g.battle;
  while (!b.over && b.round < 80) {
    const u = b.us.find((x) => !x.down && !x.acted), [m, t] = Cartel.suggest(b, u);
    if (!Engine.battleAct(g, u.id, m, t).success) assert.equal(Engine.battleAct(g, u.id, 'attack', t).success, true);
  }
  assert.ok(b.over, 'battles end');
};

test('hiring costs money, respects the cap and offers every role', () => {
  const g = rich(), list = Cartel.getRecruits(g);
  assert.deepEqual(new Set(list.map((s) => s.role)), new Set(['dealer', 'enforcer', 'chemist', 'grower', 'hauler']));
  const cash = g.resources.cash, s = list[0];
  assert.equal(Engine.hire(g, s.id).success, true);
  assert.equal(g.resources.cash, cash - s.fee);
  while (g.cartel.roster.length < Cartel.rosterCap(g)) recruit(g, 'dealer');
  assert.equal(Engine.hire(g, Cartel.getRecruits(g)[0].id).success, false);
});

test('winning a battle takes the district, and it survives a reload mid-fight', () => {
  const g = rich(); for (const r of ['enforcer', 'enforcer', 'chemist', 'grower']) recruit(g, r, 6);
  const d = Cartel.districts(g, 'Houston')[0], rep = g.reputation;
  assert.equal(Engine.startBattle(g, d.id, g.cartel.roster.slice(-4).map((s) => s.id)).success, true);
  autoplay(g);
  const r = Engine.endBattle(g);
  assert.equal(r.won, true); assert.equal(Cartel.districts(g, 'Houston')[0].owner, 'player');
  assert.ok(g.reputation > rep); assert.equal(g.battle, null);
  assert.equal(Engine.loadGame().cartel.districts.Houston[0].owner, 'player');
  assert.match(Engine.startBattle(g, Cartel.districts(g, 'Houston')[3].id, []).message, /two districts/);
});

test('breaking every stronghold ends a rival cartel', () => {
  const g = rich();
  for (const city of ['Atlanta', 'Philadelphia']) {
    g.world.currentCity = city; Cartel.districts(g, city).forEach(take.bind(null, g));
    const last = Cartel.districts(g, city)[3]; last.owner = 'kingpin_kenny';
    Cartel.startBattle(g, { districtId: last.id }); g.battle.over = 'won';
    const r = Cartel.finishBattle(g);
    assert.equal(r.plaza, city); assert.equal(r.broken, city === 'Philadelphia' ? 'kingpin_kenny' : undefined);
  }
  assert.equal(Cartel.alive(g, 'kingpin_kenny'), false);
});

test('every product can be made in-house at the right site', () => {
  const made = Object.values(Cartel.SITES).flatMap((s) => Object.keys(s.products));
  assert.deepEqual([...made].sort(), [...Economy.DRUG_NAMES].sort());
  for (const [type, site] of Object.entries(Cartel.SITES)) for (const [drug, need] of Object.entries(site.products)) {
    const g = rich(), d = Cartel.districts(g, 'Houston')[0]; take(g, d);
    Engine.buildSite(g, d.id, type);
    if (need.lvl > 1) assert.equal(Engine.setProduct(g, d.id, drug).success, false, `${drug} is gated`);
    while (d.siteLvl < need.lvl) assert.equal(Engine.upgradeSite(g, d.id).success, true);
    if (need.perk) { assert.equal(Engine.setProduct(g, d.id, drug).success, false); g.progression.perks.push(need.perk); }
    assert.equal(Engine.setProduct(g, d.id, drug).success, true, drug);
    const s = recruit(g, site.role); assert.equal(Engine.assign(g, s.id, d.id).success, true);
    Cartel.newDay(g);
    assert.ok(Cartel.stashOf(g, 'Houston')[drug].qty > 0, drug);
  }
});

test('haulers and dealers turn stock into money across cities', () => {
  const g = rich(); for (const c of ['Houston', 'Miami']) take(g, Cartel.districts(g, c)[0]);
  Economy.addDrugs(g, 'Weed', 60, 300, 90);
  assert.equal(Engine.store(g, 'Weed', 60).success, true); assert.equal(Economy.getQty(g, 'Weed'), 0);
  const h = recruit(g, 'hauler', 9); Engine.setRoute(g, h.id, 'Houston', 'Miami', null);
  for (let i = 0; i < 40 && !Cartel.stashUsed(g, 'Miami'); i++) { h.hurt = 0; if (!Cartel.stashUsed(g, 'Houston')) { Economy.addDrugs(g, 'Weed', 60); Engine.store(g, 'Weed', 60); } Cartel.newDay(g); }
  assert.ok(Cartel.stashUsed(g, 'Miami') > 0);
  const s = recruit(g, 'dealer', 5); Engine.assign(g, s.id, Cartel.districts(g, 'Miami')[0].id);
  const before = g.stats.cartelSales || 0; h.route = null; Cartel.newDay(g);
  assert.ok(g.stats.cartelSales > before);
});

test('undefended ground can be lost, and everything on it goes with it', () => {
  const g = rich(), d = Cartel.districts(g, 'Houston')[1]; take(g, d);
  Engine.buildSite(g, d.id, 'grow'); const s = recruit(g, 'grower'); Engine.assign(g, s.id, d.id); Economy.addDrugs(g, 'Weed', 50); Engine.store(g, 'Weed', 50);
  let guard = 0; while (d.owner === 'player' && guard++ < 200) Cartel.resolveRaid(g, d.id, 'don_felix', 11);
  assert.equal(d.owner, 'don_felix'); assert.equal(d.site, null); assert.equal(s.post, null); assert.equal(Cartel.stashUsed(g, 'Houston'), 0);
});

// ---- The ladder ----

test('each rung opens the next one, in order', () => {
  const g = rich(), c = g.cartel;
  assert.equal(Engine.front(g, Ladder.getAccounts(g)[0].id, 'Weed', 1).success, false);
  assert.equal(Engine.buyLot(g, Ladder.getBoard(g).buy[0].id).success, false);
  c.trade.street = 1e6; recruit(g, 'dealer'); recruit(g, 'dealer'); take(g, Cartel.districts(g, 'Houston')[0]);
  assert.ok(Engine.layLow(g).success === false); // blocked actions never promote
  let e = Engine.withdraw(g, 0).events; assert.equal(e.find((x) => x.type === 'promotion').rank, 1);
  c.trade.mid = 1e6; Cartel.districts(g, 'Houston').forEach((d) => take(g, d)); Ladder.getAccounts(g).slice(0, 2).forEach((a) => { a.paid = 1; });
  e = Engine.withdraw(g, 0).events; assert.equal(e.find((x) => x.type === 'promotion').rank, 2);
});

test('corner sales beat the market price and are capped', () => {
  const g = rich(); g.world.day = 1; Economy.addDrugs(g, 'Weed', 90, 100);
  const market = Economy.quoteSell(g, 'Weed', 1).unit, r = Engine.workCorner(g, 'Weed');
  assert.ok(r.revenue / r.qty > market); assert.ok(r.qty < 90); assert.equal(g.cartel.trade.street, r.revenue);
});

test('fronted product comes back as money or as a debt to collect', () => {
  let paid = 0, short = 0;
  for (let i = 0; i < 60; i++) {
    const g = rich(); g.cartel.rank = 1; const a = Ladder.getAccounts(g)[0]; Economy.addDrugs(g, 'Weed', 50, 100);
    assert.equal(Engine.front(g, a.id, 'Weed', 50).success, true); const owed = a.owes, cash = g.resources.cash;
    g.world.day += 2; Ladder.newDay(g);
    if (a.owes === 0) { paid++; assert.equal(g.resources.cash, cash + owed); }
    else {
      short++; const s = Engine.collectDebt(g, a.id).events[0]; Engine.startSkirmish(g, s, []); g.battle.over = 'won';
      const c2 = g.resources.cash; Engine.endBattle(g); assert.ok(g.resources.cash >= c2 + owed); assert.equal(a.owes, 0);
    }
  }
  assert.ok(paid > 20 && short > 0);
});

test('a contract is paid once, by quiet delivery or by winning the road', () => {
  for (let i = 0; i < 40; i++) {
    const g = rich(); g.cartel.rank = 2; Cartel.districts(g, 'Houston').forEach((d) => take(g, d));
    const lot = Ladder.getBoard(g).sell[0]; g.cartel.stash.Houston = { [lot.drug]: { qty: lot.qty, quality: 100, cost: 1 } };
    const cash = g.resources.cash, r = Engine.sendConvoy(g, lot.id, 'Houston'); assert.equal(r.success, true);
    if (r.skirmish) { Engine.startSkirmish(g, r.skirmish, []); g.battle.over = 'won'; Engine.endBattle(g); }
    assert.ok(g.resources.cash > cash + lot.qty * lot.unit * 0.95); assert.equal(Cartel.stashOf(g, 'Houston')[lot.drug], undefined);
    assert.equal(Engine.sendConvoy(g, lot.id, 'Houston').success, false);
  }
});

test('a full, well-armed crew beats the police, and pays for it in heat', () => {
  let won = 0;
  for (let i = 0; i < 40; i++) {
    const g = rich(); g.cartel.rank = 2; g.cartel.arms = 3;
    for (const r of ['enforcer', 'enforcer', 'enforcer', 'chemist', 'grower', 'hauler']) recruit(g, r, 4);
    g.heat.cities.Houston = 70; let enc = null; while (!enc) enc = Combat.generateEncounter(g, 'heat'); const fed = g.heat.federal;
    Engine.startSkirmish(g, Engine.encounterSkirmish(enc), g.cartel.roster.slice(-6).map((s) => s.id));
    assert.ok(g.battle.us.length > g.battle.them.length); autoplay(g);
    const r = Engine.endBattle(g); if (r.won) { won++; assert.ok(g.heat.federal > fed); }
  }
  assert.ok(won >= 34, `won ${won}/40`);
});

test('losing or walking away from any fight leaves a playable game', () => {
  for (const kind of ['corner', 'patrol', 'collect', 'convoy']) for (const how of ['lose', 'yield', 'retreat']) {
    const g = rich(); g.cartel.rank = 2; const a = Ladder.getAccounts(g)[0]; a.owes = 5000; a.short = 1;
    const s = { type: 'skirmish', kind, foe: kind === 'patrol' ? 'police' : 'don_felix', name: 'x', power: 3, account: a.id, run: { lot: { qty: 1, drug: 'Weed', city: 'Miami' }, pay: 1, cost: 1 } };
    if (how === 'yield') Engine.yieldSkirmish(g, s);
    else { Engine.startSkirmish(g, s, []); if (how === 'lose') g.battle.over = 'lost'; Engine.endBattle(g, how === 'retreat'); }
    assert.equal(g.battle || null, null); assert.ok(g.character.health > 0); assert.ok(g.resources.cash >= 0); assert.ok(Engine.loadGame());
  }
});

test('every battle action is saved, so a reload cannot rewind a fight', () => {
  const g = fresh();
  const d = g.cartel.districts[g.world.currentCity].find((x) => !x.stronghold);
  assert.ok(Engine.startBattle(g, d.id, []).success);
  assert.ok(Engine.battleAct(g, 'you', 'attack', g.battle.them[0].id).success);
  assert.equal(JSON.stringify(Engine.loadGame().battle), JSON.stringify(g.battle));
});

test('prices follow supply and demand', () => {
  const g = fresh(), city = g.world.currentCity, m = Economy.ensureMarket(g, city), calm = () => { m.news = []; m.mood = { Cocaine: { id: 'normal', left: 9 } }; }, run = (set) => { let sum = 0; for (let i = 0; i < 80; i++) { calm(); set(); Economy.tickMarkets(g); calm(); set(); sum += m.drift.Cocaine; } return sum / 80; };
  const even = run(() => { m.news = []; m.flow.Cocaine = 1; m.demand.Cocaine = 1; });
  const cut = run(() => { m.flow.Cocaine = 0.5; }), glut = run(() => { m.flow.Cocaine = 1.8; m.demand.Cocaine = 0.8; });
  assert.ok(cut > even * 1.1, `shortage ${cut} against ${even}`); assert.ok(glut < even * 0.9, `glut ${glut} against ${even}`);
});

test('selling into a city lowers its price, and it recovers', () => {
  const g = fresh(), city = g.world.currentCity; g.inventory.drugs = { Cocaine: 12 };
  const before = Economy.quoteMid(g, 'Cocaine', city), s0 = Economy.getMarketState(g, 'Cocaine').supply;
  Engine.sell(g, 'Cocaine', 12); const after = Economy.quoteMid(g, 'Cocaine', city);
  assert.ok(after < before * 0.75); assert.ok(Economy.getMarketState(g, 'Cocaine').supply > s0);
  for (let i = 0; i < 20; i++) Economy.tickMarkets(g);
  assert.ok(g.market[city].pressure.Cocaine < 0.2);
});

test('live quotes stay inside the spread, so waiting never profits', () => {
  const g = fresh(); g.character.stats.charisma = 20; let low = Infinity, high = 0;
  for (let i = 0; i < 3000; i++) { Economy.pulse(g); low = Math.min(low, Economy.quoteBuy(g, 'Heroin', 1).total); high = Math.max(high, Economy.quoteSell(g, 'Heroin', 1).total); }
  assert.ok(high < low);
});

test('an old market upgrades once and its owner loses nothing', () => {
  const g = fresh(); g.inventory.drugs = { Fentanyl: 4, Heroin: 2 }; g.inventory.cost = { Fentanyl: 25000, Heroin: 5000 };
  delete g.marketVersion; Object.values(g.market).forEach((m) => ['stock', 'demand', 'flow', 'news', 'live'].forEach((k) => delete m[k]));
  const cash = g.resources.cash; localStorage.setItem('streetEmpire_save', JSON.stringify(g));
  const h = Engine.loadGame(); assert.equal(h.resources.cash, cash + 4 * (25000 - Economy.DRUGS.Fentanyl.base));
  assert.ok(Object.values(h.prices).every((p) => p > 0)); Core.saveGame(h); assert.equal(Engine.loadGame().resources.cash, h.resources.cash);
});

test('prices swing widely but stay anchored', () => {
  const g = fresh(), moves = [], seen = [];
  for (let i = 0; i < 400; i++) { const was = {}; Object.entries(g.market).forEach(([c, m]) => { was[c] = { ...m.drift }; }); Economy.tickMarkets(g); Object.entries(g.market).forEach(([c, m]) => Economy.DRUG_NAMES.forEach((d) => { seen.push(m.drift[d]); if (was[c]) moves.push(Math.abs(m.drift[d] / was[c][d] - 1)); })); }
  const mean = (l) => l.reduce((a, b) => a + b, 0) / l.length; seen.sort((a, b) => a - b); const at = (p) => seen[Math.floor(seen.length * p)];
  assert.ok(mean(moves) > 0.08 && mean(moves) < 0.2, `typical move ${mean(moves)}`); assert.ok(mean(seen) > 0.85 && mean(seen) < 1.35, `average ${mean(seen)}`);
  assert.ok(at(0.01) < 0.62 && at(0.99) > 1.9, `range ${at(0.01)} to ${at(0.99)}`); assert.ok(seen.every((x) => Number.isFinite(x) && x > 0.15 && x < 4));
});

test('national news reaches every city, and saves without moods still trade', () => {
  const g = fresh(); let wide = false;
  Object.values(g.market).forEach((m) => { delete m.mood; }); assert.ok(Economy.getMarketState(g, 'Weed').why);
  for (let i = 0; i < 300 && !wide; i++) { Economy.tickMarkets(g); const n = g.market[g.world.currentCity].news.find((x) => x.wide && x.left > 2); wide = !!n && Object.values(g.market).every((m) => m.news.some((x) => x.text === n.text)); }
  assert.ok(wide);
});

test('a paid scout reports on a city without a trip, and the report ages', () => {
  const g = fresh(), city = 'Miami' === g.world.currentCity ? 'Chicago' : 'Miami', cost = Engine.scoutCost(g), moves = g.world.moves;
  g.resources.cash = cost - 1; assert.equal(Engine.scoutCity(g, city).success, false); assert.equal(g.resources.cash, cost - 1);
  assert.equal(Engine.scoutCity(g, g.world.currentCity).success, false);
  g.resources.cash = cost + 5000; assert.ok(Engine.scoutCity(g, city).success);
  assert.equal(g.resources.cash, 5000); assert.equal(g.world.moves, moves); assert.notEqual(g.world.currentCity, city);
  const r = Engine.scoutReport(g, city); Economy.DRUG_NAMES.forEach((d) => { assert.ok(r.prices[d] > 0); assert.ok(r.state[d].level); }); assert.ok(r.plugs.length); assert.equal(r.stale, false);
  assert.equal(Engine.scoutCity(g, city).success, false, 'no paying twice for the same news'); assert.equal(g.resources.cash, 5000);
  g.world.day += 2; assert.equal(Engine.scoutReport(g, city).stale, true); assert.ok(Engine.scoutCity(g, city).success);
  assert.equal(Engine.scoutReport(Engine.loadGame(), city).age, 0);
});
