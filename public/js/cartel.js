// ============================================================
// Street Empire - Cartel
// Your people, the ground they hold, the supply chain between
// cities, and the squad battles that decide who keeps what.
// ============================================================

(function () {
  'use strict';

  const { Core, World, Economy, Combat, NPCs } = window;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const rnd = (lo, hi) => lo + Math.random() * (hi - lo);
  const randInt = (lo, hi) => Math.floor(rnd(lo, hi + 1));
  const chance = (p) => Math.random() < p;
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const money = (n) => '$' + Math.round(n).toLocaleString();
  const fail = (message) => ({ success: false, message });
  const ok = (message, extra) => ({ success: true, message, ...extra });

  // ---- The five jobs ----------------------------------------------------

  const ROLES = {
    dealer: { name: 'Dealer', plural: 'Dealers', fee: 1400, wage: 130, hp: [42, 10], atk: [11, 3],
      job: 'Sells from the city stash every day.', special: { id: 'buyoff', name: 'Buy off', cd: 2, target: 'enemy', text: 'Pay a wounded enemy to walk away.' } },
    enforcer: { name: 'Enforcer', plural: 'Enforcers', fee: 1800, wage: 170, hp: [60, 16], atk: [17, 4],
      job: 'Takes ground and guards it.', special: { id: 'suppress', name: 'Pin down', cd: 3, target: 'enemy', text: 'Lighter hit. The target loses their next move.' } },
    chemist: { name: 'Chemist', plural: 'Chemists', fee: 3200, wage: 260, hp: [40, 10], atk: [10, 2.5],
      job: 'Runs a lab that turns out product daily.', special: { id: 'firebomb', name: 'Firebomb', cd: 3, target: 'all', text: 'Hits every enemy, cover or not.' } },
    grower: { name: 'Grower', plural: 'Growers', fee: 1600, wage: 140, hp: [48, 11], atk: [10, 2.5],
      job: 'Works a grow house for free product.', special: { id: 'patch', name: 'Patch up', cd: 2, target: 'ally', text: 'Heals one of your own.' } },
    hauler: { name: 'Hauler', plural: 'Haulers', fee: 2000, wage: 180, hp: [50, 12], atk: [12, 3],
      job: 'Moves stash between two cities.', special: { id: 'ram', name: 'Ram', cd: 3, target: 'enemy', text: 'Heavy hit that wrecks cover.' } }
  };
  const TRAITS = {
    cold: { name: 'Cold', text: '+15% damage' }, tough: { name: 'Tough', text: '+20% health' }, quick: { name: 'Quick', text: 'Harder to hit' },
    loyal: { name: 'Loyal', text: 'Never walks out' }, sharp: { name: 'Sharp', text: '+20% output' }, cheap: { name: 'Hungry', text: 'Half wages' }
  };
  const FIRST = 'Marisol Tito Rosa Nando Ximena Beto Luz Chuy Paloma Rafa Inez Memo Yadira Lalo Carmen Dre Tasha Marcus Keisha Omar Nadia Viktoriya Sal Gina Hector Pilar Ruben Alma Cisco Noor Dante Ines Ezra Mina Joaquin Vera Teo Sol Kofi Lena'.split(' ');
  const LAST = 'Vega Montoya Reyes Salcedo Ortega Bishop Navarro Cruz Delgado Okafor Pena Quiroga Santos Trejo Barrios Coleman Fuentes Galvan Ibarra Lozano Mercer Rojas Serrano Tovar Wade Zamora Baptiste Marchetti Haddad Solis'.split(' ');

  // ---- Rival cartels and their ground ----------------------------------

  const CARTELS = {
    kingpin_kenny: { name: 'The Osei Outfit', color: '#e0a63a', cities: ['Atlanta', 'Philadelphia'] },
    ice_queen: { name: 'Petrov Syndicate', color: '#7fb4d8', cities: ['New York', 'Chicago'] },
    lil_prophet: { name: 'The Choir', color: '#a98bd6', cities: ['Detroit', 'Denver'] },
    don_felix: { name: 'Casa Castillo', color: '#d9604c', cities: ['Miami', 'Houston', 'Phoenix'] },
    byte: { name: 'Dead Drop', color: '#6fc7a4', cities: ['Seattle', 'Los Angeles', 'Las Vegas'] }
  };
  const GROUND = { // three more districts per city; the last is the rival's stronghold
    Miami: ['Hialeah Yards', 'Calle Ocho', 'Star Island Compound'], 'New York': ['Hunts Point', 'Brighton Beach', 'Red Hook Terminal'],
    'Los Angeles': ['Boyle Heights', 'San Pedro', 'Vernon Warehouses'], Chicago: ['Pilsen', 'Back of the Yards', 'Goose Island'],
    Houston: ['Gulfton', 'Second Ward', 'Ship Channel'], Detroit: ['Delray', 'Hamtramck', 'Packard Works'],
    Atlanta: ['Bankhead', 'Buford Highway', 'Buckhead Tower'], Philadelphia: ['Kensington', 'Port Richmond', 'Navy Yard'],
    'Las Vegas': ['Naked City', 'Paradise', 'The Count House'], Seattle: ['White Center', 'SoDo', 'Harbor Island'],
    Denver: ['Globeville', 'Colfax', 'Stockyards'], Phoenix: ['Maryvale', 'South Mountain', 'Desert Airstrip']
  };
  const TOUGHNESS = { Detroit: 0, Seattle: 0, Atlanta: 0, Denver: 0, Philadelphia: 1, Phoenix: 1, Houston: 0, Miami: 0, 'Las Vegas': 1, 'Los Angeles': 2, Chicago: 2, 'New York': 2 };
  // Every product in the game can be made in-house. `lvl` is the site level it takes.
  const SITES = {
    grow: { name: 'Grow house', role: 'grower', cost: 9000, text: 'A grower here fills the city stash daily.',
      products: { Weed: { lvl: 1 }, Edibles: { lvl: 1 }, Shrooms: { lvl: 2 } } },
    lab: { name: 'Lab', role: 'chemist', cost: 30000, text: 'A chemist here fills the city stash daily.',
      products: { Adderall: { lvl: 1 }, Xanax: { lvl: 1 }, Molly: { lvl: 1 }, Crack: { lvl: 1 }, Lean: { lvl: 1 }, LSD: { lvl: 2 }, Meth: { lvl: 2 }, Ketamine: { lvl: 2 }, Heroin: { lvl: 2 },
        Cocaine: { lvl: 3 }, Fentanyl: { lvl: 3 }, Designer: { lvl: 3, perk: 'the_cook' }, 'Blue Sky': { lvl: 3, perk: 'heisenberg' } } }
  };
  const SITE_MAX = 3;
  const siteUpgradeCost = (d) => Math.round(SITES[d.site].cost * (d.siteLvl === 1 ? 1.5 : 3.2));

  const ownerOf = (city) => Object.keys(CARTELS).find((id) => CARTELS[id].cities.includes(city));

  function prepare(game) {
    const c = game.cartel ||= { name: `Casa ${game.character.name}`, roster: [], recruits: {}, districts: {}, stash: {}, fallen: [], nextId: 1, wars: { won: 0, lost: 0 } };
    World.CITIES.forEach(({ name }) => {
      if (c.districts[name]) return;
      const block = World.getCityLocations(name).find((l) => l.type === 'block'), t = TOUGHNESS[name], owned = game.territory[name] || [];
      c.districts[name] = [
        { id: block.id, name: block.name.replace(/ Block$/, ''), power: 1 + t },
        ...GROUND[name].map((n, i) => ({ id: `${name}-${i}`.toLowerCase().replace(/\s/g, '-'), name: n, power: [2, 4, 7][i] + t, stronghold: i === 2 }))
      ].map((d) => ({ income: 400 + d.power * 260, owner: owned.includes(d.id) ? 'player' : ownerOf(name), site: null, siteLvl: 1, product: null, ...d }));
    });
    if (!c.started) {
      c.started = true;
      const first = makeSoldier(game, 'enforcer', 1);
      Object.assign(first, { trait: 'loyal', loyalty: 85 });
      c.roster.push(first);
    }
    return c;
  }

  const state = (game) => game.cartel || prepare(game);
  const districts = (game, city) => state(game).districts[city];
  const findDistrict = (game, id) => Object.entries(state(game).districts).flatMap(([city, l]) => l.map((d) => ({ d, city }))).find((x) => x.d.id === id);
  const ownedDistricts = (game) => Object.entries(state(game).districts).flatMap(([city, l]) => l.filter((d) => d.owner === 'player').map((d) => ({ ...d, city })));
  const soldier = (game, id) => state(game).roster.find((s) => s.id === id);
  const isPlaza = (game, city) => districts(game, city).every((d) => d.owner === 'player');
  const districtsHeldBy = (game, id) => Object.values(state(game).districts).flat().filter((d) => d.owner === id).length;
  const strongholdsOf = (game, id) => Object.values(state(game).districts).flat().filter((d) => d.owner === id && d.stronghold).length;

  // ---- Hiring -----------------------------------------------------------

  function makeSoldier(game, role, lvl) {
    const R = ROLES[role], trait = pick(Object.keys(TRAITS)), c = game.cartel;
    return { id: 's' + c.nextId++, name: `${pick(FIRST)} ${pick(LAST)}`, role, lvl, xp: 0, trait, loyalty: randInt(55, 75), hurt: 0, post: null, route: null, kills: 0,
      fee: Math.round((R.fee * Math.pow(lvl, 1.55) * rnd(0.9, 1.15)) / 50) * 50, wage: Math.round((R.wage * (0.6 + lvl * 0.4) * (trait === 'cheap' ? 0.5 : 1)) / 5) * 5 };
  }

  const rosterCap = (game) => 5 + ownedDistricts(game).length + Math.floor(game.character.level / 2);

  /** Five people looking for work in this city today, one per job. */
  function getRecruits(game, city = game.world.currentCity) {
    const c = state(game), r = c.recruits[city];
    if (r && r.day === game.world.day) return r.list;
    const top = clamp(1 + Math.floor(game.character.level / 3), 1, 5);
    const list = Object.keys(ROLES).map((role) => makeSoldier(game, role, clamp(randInt(1, top) - (chance(0.4) ? 1 : 0), 1, 5)));
    c.recruits[city] = { day: game.world.day, list };
    return list;
  }

  function hire(game, id) {
    const c = state(game), list = getRecruits(game), s = list.find((x) => x.id === id);
    if (!s) return fail('They found other work.');
    if (c.roster.length >= rosterCap(game)) return fail(`You can carry ${rosterCap(game)} people. Take more ground or level up.`);
    if (game.resources.cash < s.fee) return fail(`${s.name} wants ${money(s.fee)} to sign.`);
    game.resources.cash -= s.fee;
    list.splice(list.indexOf(s), 1);
    c.roster.push(s);
    return ok(`${s.name} is in. ${ROLES[s.role].name}, level ${s.lvl}.`);
  }

  function dismiss(game, id) {
    const c = state(game), s = soldier(game, id);
    if (!s) return fail('They already left.');
    c.roster.splice(c.roster.indexOf(s), 1);
    return ok(`You cut ${s.name} loose.`);
  }

  // ---- Posts, sites, routes --------------------------------------------

  const posted = (game, districtId, role) => state(game).roster.filter((s) => s.post === districtId && (!role || s.role === role));

  /** Why someone can't take a post, or null when they can. */
  function postBlocker(game, s, districtId) {
    const f = findDistrict(game, districtId);
    if (!f || f.d.owner !== 'player') return "You don't hold that ground.";
    if (s.role === 'hauler') return 'Haulers run routes, not corners.';
    const need = s.role === 'grower' ? 'grow' : s.role === 'chemist' ? 'lab' : null;
    if (need && f.d.site !== need) return `Needs a ${SITES[need].name.toLowerCase()} there.`;
    if (need && posted(game, districtId, s.role).some((x) => x !== s)) return 'Someone already works that site.';
    if (s.role === 'dealer' && posted(game, districtId, 'dealer').filter((x) => x !== s).length >= 2) return 'Two dealers already work that ground.';
    if (s.role === 'enforcer' && posted(game, districtId, 'enforcer').filter((x) => x !== s).length >= 3) return 'Three guards is the limit.';
    return null;
  }

  function assign(game, id, districtId) {
    const s = soldier(game, id);
    if (!s) return fail('They already left.');
    if (!districtId) { s.post = null; s.route = null; return ok(`${s.name} is back with you.`); }
    const why = postBlocker(game, s, districtId);
    if (why) return fail(why);
    s.post = districtId;
    return ok(`${s.name} is posted to ${findDistrict(game, districtId).d.name}.`);
  }

  function setRoute(game, id, from, to, drug) {
    const s = soldier(game, id);
    if (!s || s.role !== 'hauler') return fail('Only haulers run routes.');
    if (from === to) return fail('Pick two different cities.');
    if (!stashCap(game, from) || !stashCap(game, to)) return fail('You need ground in both cities.');
    s.route = { from, to, drug: drug || null }; s.post = null;
    return ok(`${s.name} runs ${from} to ${to} from tomorrow.`);
  }

  function buildSite(game, districtId, type) {
    const f = findDistrict(game, districtId), S = SITES[type];
    if (!f || f.d.owner !== 'player') return fail("You don't hold that ground.");
    if (!S) return fail('Unknown site.');
    if (f.d.site) return fail('There is already a site here.');
    if (game.resources.cash < S.cost) return fail(`A ${S.name.toLowerCase()} costs ${money(S.cost)}.`);
    game.resources.cash -= S.cost;
    f.d.site = type; f.d.siteLvl = 1; f.d.product = Object.keys(S.products)[0];
    return ok(`${S.name} is up in ${f.d.name}. Now it needs a ${S.role}.`);
  }

  function upgradeSite(game, districtId) {
    const f = findDistrict(game, districtId);
    if (!f || !f.d.site || f.d.owner !== 'player') return fail('Nothing to upgrade.');
    if (f.d.siteLvl >= SITE_MAX) return fail('It is as good as it gets.');
    const cost = siteUpgradeCost(f.d);
    if (game.resources.cash < cost) return fail(`The upgrade costs ${money(cost)}.`);
    game.resources.cash -= cost; f.d.siteLvl += 1;
    return ok(`${SITES[f.d.site].name} in ${f.d.name} is now level ${f.d.siteLvl}.`);
  }

  function productBlocker(game, d, drug) {
    const p = SITES[d.site].products[drug];
    if (!p) return "That site can't make it.";
    if (d.siteLvl < p.lvl) return `Needs a level ${p.lvl} site.`;
    if (p.perk && !window.Progression.hasPerk(game, p.perk)) return 'Needs a chemist perk you have not learned.';
    return null;
  }

  function setProduct(game, districtId, drug) {
    const f = findDistrict(game, districtId);
    const why = f && f.d.site ? productBlocker(game, f.d, drug) : "That site can't make it.";
    if (why) return fail(why);
    f.d.product = drug;
    return ok(`${f.d.name} switches to ${drug}.`);
  }

  // ---- City stash -------------------------------------------------------

  const stashCap = (game, city) => districts(game, city).filter((d) => d.owner === 'player').length * ((state(game).rank || 0) >= 2 ? 320 : 90);
  const stashOf = (game, city) => (state(game).stash[city] ||= {});
  const stashUsed = (game, city) => Object.values(stashOf(game, city)).reduce((a, s) => a + s.qty, 0);

  function addStash(game, city, drug, qty, quality = 100, cost = 0) {
    qty = Math.min(Math.floor(qty), stashCap(game, city) - stashUsed(game, city));
    if (qty <= 0) return 0;
    const st = stashOf(game, city), s = st[drug] ||= { qty: 0, quality: 100, cost: 0 }, n = s.qty + qty;
    s.quality = (s.quality * s.qty + quality * qty) / n; s.cost = (s.cost * s.qty + cost * qty) / n; s.qty = n;
    return qty;
  }
  function takeStash(game, city, drug, qty) {
    const st = stashOf(game, city), s = st[drug], n = s ? Math.min(s.qty, qty) : 0;
    if (n) { s.qty -= n; if (!s.qty) delete st[drug]; }
    return n;
  }

  function store(game, drug, qty) {
    const city = game.world.currentCity, have = Economy.getQty(game, drug);
    qty = Math.min(Math.floor(qty), have);
    if (!stashCap(game, city)) return fail('Take a district here first. Your people need somewhere to keep it.');
    if (qty <= 0) return fail(`You aren't carrying ${drug}.`);
    const n = addStash(game, city, drug, qty, Economy.getQuality(game, drug), Economy.getAvgCost(game, drug));
    if (!n) return fail('The stash is full.');
    Economy.removeDrugs(game, drug, n);
    return ok(`${n} ${drug} into the ${city} stash.`);
  }
  function collect(game, drug, qty) {
    const city = game.world.currentCity, s = stashOf(game, city)[drug];
    if (!s) return fail('Nothing there.');
    const n = Math.min(Math.floor(qty), s.qty, Economy.freeSpace(game));
    if (n <= 0) return fail('No room to carry it.');
    const { quality, cost } = s;
    takeStash(game, city, drug, n);
    Economy.addDrugs(game, drug, n, cost, quality);
    return ok(`Picked up ${n} ${drug}.`);
  }

  // ---- What a day brings ------------------------------------------------

  const boost = (s) => (s.trait === 'sharp' ? 1.2 : 1) * (0.7 + s.loyalty / 333);
  const base = (d) => Economy.DRUGS[d].base;
  const outputOf = (s, d) => Math.max(1, Math.round(((s.role === 'grower' ? 3000 + 1800 * s.lvl : 7500 + 3600 * s.lvl) * boost(s) * [1, 1.35, 1.8][(d.siteLvl || 1) - 1]) / base(d.product)));
  const supplyCost = (s, d) => Math.round(outputOf(s, d) * base(d.product) * (d.site === 'lab' ? 0.24 : 0.08));
  const dealerCap = (s) => (7000 + 4500 * s.lvl) * boost(s);
  const haulCap = (s) => Math.round((22 + 14 * s.lvl) * (s.trait === 'sharp' ? 1.2 : 1));
  const haulRisk = (game, s) => clamp(0.09 + ((game.heat.cities[s.route.from] || 0) + (game.heat.cities[s.route.to] || 0)) / 200 * 0.22 - s.lvl * 0.012, 0.02, 0.4);

  function gain(s, xp) {
    s.xp += xp;
    if (s.lvl < 10 && s.xp >= s.lvl * 60) { s.xp -= s.lvl * 60; s.lvl += 1; s.wage = Math.round(s.wage * 1.18 / 5) * 5; return true; }
    return false;
  }

  function newDay(game) {
    const c = state(game), lines = [], events = [];
    const add = (text, good, amount) => lines.push({ text, good, amount });
    const working = c.roster.filter((s) => !s.hurt);

    // Payroll first: people who aren't paid don't work.
    let wages = 0; const leaving = [];
    c.roster.forEach((s) => {
      if (game.resources.cash >= s.wage) { game.resources.cash -= s.wage; wages += s.wage; s.loyalty = Math.min(100, s.loyalty + 1.5); s.unpaid = 0; }
      else { s.unpaid = (s.unpaid || 0) + 1; s.loyalty -= s.trait === 'loyal' ? 6 : 16; if (s.loyalty <= 15 && s.trait !== 'loyal') leaving.push(s); }
      if (s.hurt > 0 && --s.hurt === 0) add(`${s.name} is back on their feet.`, true);
    });
    if (wages) add(`Payroll, ${c.roster.length} people`, false, -wages);
    if (c.roster.some((s) => s.unpaid)) add('Some of your people went unpaid. They noticed.', false);
    leaving.forEach((s) => { c.roster.splice(c.roster.indexOf(s), 1); add(`${s.name} walked out.`, false); });

    let made = 0, supplies = 0, sold = 0, soldQty = 0, lost = 0;
    Object.entries(c.districts).forEach(([city, list]) => list.forEach((d) => {
      if (d.owner !== 'player') return;
      const maker = d.site && working.find((s) => s.post === d.id && s.role === SITES[d.site].role);
      if (maker && !maker.unpaid) {
        const cost = supplyCost(maker, d), want = outputOf(maker, d);
        if (game.resources.cash < cost) { add(`${maker.name} had no money for supplies in ${d.name}.`, false); return; }
        const n = addStash(game, city, d.product, want, Math.min(100, 74 + (d.siteLvl || 1) * 6 + maker.lvl), cost / want);
        if (!n) { add(`The ${city} stash is full. ${maker.name} stopped work.`, false); return; }
        const paid = Math.round(cost * n / want); game.resources.cash -= paid; supplies += paid; made += n; if (gain(maker, 9)) add(`${maker.name} is now level ${maker.lvl}.`, true);
      }
    }));
    working.filter((s) => s.route && !s.unpaid).forEach((s) => {
      const { from, to } = s.route, st = stashOf(game, from);
      const drug = s.route.drug || Object.keys(st).sort((a, b) => st[b].qty * base(b) - st[a].qty * base(a))[0];
      if (!drug || !st[drug]) return;
      const { quality, cost } = st[drug], room = stashCap(game, to) - stashUsed(game, to), n = takeStash(game, from, drug, Math.min(haulCap(s), room));
      if (!n) return;
      if (chance(haulRisk(game, s))) { s.hurt = randInt(2, 3); lost += n; add(`${s.name} was hit on the road. ${n} ${drug} gone.`, false); return; }
      addStash(game, to, drug, n, quality, cost);
      add(`${s.name} moved ${n} ${drug} to ${to}.`, true);
      if (gain(s, 14)) add(`${s.name} is now level ${s.lvl}.`, true);
    });
    working.filter((s) => s.role === 'dealer' && s.post && !s.unpaid).forEach((s) => {
      const f = findDistrict(game, s.post); if (!f || f.d.owner !== 'player') return;
      const st = stashOf(game, f.city); let left = dealerCap(s) * (isPlaza(game, f.city) ? 1.25 : 1), take = 0;
      Economy.ensureMarket(game, f.city);
      Object.keys(st).sort((a, b) => base(b) - base(a)).forEach((drug) => {
        const price = Economy.quoteMid(game, drug, f.city, true) * 0.8 * (0.5 + st[drug].quality / 200), n = Math.min(st[drug].qty, Math.floor(left / price));
        if (n <= 0) return;
        takeStash(game, f.city, drug, n); Economy.absorb(game, f.city, drug, n * 0.2); left -= n * price; take += n * price; soldQty += n;
      });
      if (take) { sold += take; Core.adjustHeat(game, f.city, 1.2); if (gain(s, 8)) add(`${s.name} is now level ${s.lvl}.`, true); }
    });
    if (made) add(`Growers and chemists turned out ${made} units`, true, supplies ? -supplies : undefined);
    if (sold) { sold = Math.round(sold); if (c.trade) c.trade.mid += sold; game.resources.cash += sold; game.stats.cartelSales = (game.stats.cartelSales || 0) + sold; add(`Dealers moved ${soldQty} units`, true, sold); }

    // Rivals push back. More ground, more attention.
    const mine = ownedDistricts(game);
    if (mine.length && game.world.day > 4 && chance(Math.min(0.42, 0.1 + mine.length * 0.035))) {
      const target = pick(mine), foe = rivalFor(game, target.city);
      if (foe) {
        const power = clamp(target.power + randInt(-1, 1) + Math.floor(game.world.day / 18), 1, 11);
        if (target.city === game.world.currentCity) events.push({ type: 'raid', districtId: target.id, name: target.name, city: target.city, foe, power });
        else add(...resolveRaid(game, target.id, foe, power));
      }
    }
    // Law pressure on sites in hot cities
    mine.filter((d) => d.site).forEach((d) => {
      const heat = game.heat.cities[d.city] || 0;
      if (heat > 45 && chance((heat - 40) / 600)) { if (d.city === game.world.currentCity) { if (!events.length) events.push({ type: 'raid', districtId: d.id, name: d.name, city: d.city, foe: 'police', power: clamp(3 + Math.floor(heat / 20), 3, 8) }); return; } const real = findDistrict(game, d.id).d; real.site = null; posted(game, d.id).forEach((s) => { if (s.role === 'grower' || s.role === 'chemist') { s.post = null; s.hurt = 3; } }); add(`Police took the ${SITES[d.site].name.toLowerCase()} in ${d.name}.`, false); }
    });
    return { lines, events };
  }

  const alive = (game, id) => { const r = game.npcState && game.npcState.rivals && game.npcState.rivals[id]; return !r || r.alive; };
  function rivalFor(game, city) {
    const own = ownerOf(city);
    if (alive(game, own)) return own;
    const left = Object.keys(CARTELS).filter((id) => alive(game, id));
    return left.length ? pick(left) : null;
  }

  const guardPower = (game, districtId) => posted(game, districtId).filter((s) => !s.hurt).reduce((a, s) => a + (s.role === 'enforcer' ? 1.5 + s.lvl * 1.1 : 0.5 + s.lvl * 0.3), 0);
  const holdChance = (game, districtId, power) => { const g = guardPower(game, districtId) + 1.2; return clamp(g / (g + power * 0.75), 0.08, 0.95); };

  /** Your guards handle it without you. Returns a line for the morning report. */
  function resolveRaid(game, districtId, foe, power) {
    const { d, city } = findDistrict(game, districtId), guards = posted(game, districtId);
    if (foe === 'police' && !chance(holdChance(game, districtId, power))) { shutSite(game, d); return [`Police cleared out ${d.name}. The site is gone.`, false]; }
    if (chance(holdChance(game, districtId, power))) {
      guards.forEach((s) => gain(s, 12)); game.reputation += 10;
      return [`${foeName(foe)} hit ${d.name}. Your guards held it.`, true];
    }
    lose(game, d, city, foe);
    guards.forEach((s) => { s.post = null; s.hurt = randInt(2, 4); });
    return [`${CARTELS[foe].name} took ${d.name} in ${city}.`, false];
  }
  function shutSite(game, d) { d.site = null; posted(game, d.id).forEach((s) => { if (s.role === 'grower' || s.role === 'chemist') { s.post = null; s.hurt = 3; } }); }
  function lose(game, d, city, foe) {
    if (foe === 'police') return shutSite(game, d);
    d.owner = foe; d.site = null; d.power = Math.max(d.power, 2);
    state(game).roster.forEach((s) => { if (s.post === d.id) s.post = null; if (s.route && (!stashCap(game, s.route.from) || !stashCap(game, s.route.to))) s.route = null; });
    const t = (game.territory[city] || []).filter((x) => x !== d.id); if (t.length) game.territory[city] = t; else delete game.territory[city];
    const over = stashUsed(game, city) - stashCap(game, city);
    if (over > 0) { let k = over; Object.keys(stashOf(game, city)).forEach((x) => { k -= takeStash(game, city, x, k); }); }
    game.reputation = Math.max(0, game.reputation - 20);
  }

  // ---- Battles ----------------------------------------------------------
  // Everyone on your side acts once, then the other side does. Enemies show
  // what they are about to do, so a turn is a plan rather than a dice roll.

  const NPC_ROLE = { muscle: 'enforcer', cook: 'chemist', dealer: 'dealer', driver: 'hauler', lookout: 'hauler' };
  const COPS = { name: 'Police', color: '#5b8cff' };
  const foeName = (id) => (id === 'police' ? COPS.name : id && CARTELS[id] ? CARTELS[id].name : 'Unknown crew');
  const ENEMY = {
    officer: { name: 'Officer', hp: 0.85, atk: 0.85, dodge: 0.03 }, tactical: { name: 'Tactical', hp: 1.3, atk: 1.1, dodge: 0 }, sergeant: { name: 'Sergeant', hp: 1.35, atk: 1.05, dodge: 0.03 },
    gunman: { name: 'Gunman', hp: 1, atk: 1, dodge: 0 }, runner: { name: 'Runner', hp: 0.75, atk: 0.85, dodge: 0.2 },
    shotgun: { name: 'Heavy', hp: 1.35, atk: 1.15, dodge: -0.05 }, captain: { name: 'Captain', hp: 1.7, atk: 1.25, dodge: 0.05 }, boss: { name: 'Boss', hp: 2.6, atk: 1.45, dodge: 0.05 }
  };

  const arms = (game) => (window.Ladder ? window.Ladder.armsBonus(game) : 1);
  const maxSquad = (game) => (window.Ladder ? window.Ladder.rank(game).squad : 4);
  function fighter(s, kit = 1) {
    const R = ROLES[s.role], hp = Math.round((R.hp[0] + R.hp[1] * s.lvl) * kit * (s.trait === 'tough' ? 1.2 : 1));
    return { id: s.id, side: 'us', name: s.name, role: s.role, lvl: s.lvl, hp, max: hp, atk: (R.atk[0] + R.atk[1] * s.lvl) * kit * (s.trait === 'cold' ? 1.15 : 1), dodge: s.trait === 'quick' ? 0.15 : 0, cover: false, stun: 0, cd: 0, acted: false, down: false };
  }
  function bossFighter(game) {
    const w = Combat.getEquippedWeapon(game), hp = Math.round(60 + game.character.health * 0.55 + game.character.level * 6);
    return { id: 'you', side: 'us', name: game.character.name, role: 'boss', lvl: game.character.level, hp, max: hp, atk: 13 + w.damage * 1.7 + game.character.stats.intimidation * 0.8 + game.character.level, dodge: 0.05, cover: false, stun: 0, cd: 0, acted: false, down: false };
  }
  const BOSS_SPECIAL = { id: 'rally', name: 'Rally', cd: 3, target: 'self', text: 'Everyone hits 35% harder until the next round.' };
  const specialOf = (u) => (u.role === 'boss' ? BOSS_SPECIAL : ROLES[u.role] && ROLES[u.role].special);

  /** Who can fight in this city today. */
  function getAvailableFighters(game, city = game.world.currentCity) {
    const named = game.crew.filter((n) => n.alive && NPC_ROLE[n.role]).map((n) => ({ id: 'npc:' + n.id, name: n.nickname || n.fullName || n.name, role: NPC_ROLE[n.role], lvl: clamp(2 + Math.floor(game.character.level / 3), 2, 7), trait: null, named: true }));
    const mine = state(game).roster.filter((s) => !s.hurt && !s.route && (!s.post || findDistrict(game, s.post).city === city));
    return [...mine, ...named];
  }

  const headcount = (p) => (p <= 2 ? 2 : p <= 4 ? 3 : p <= 7 ? 4 : 5), enemyHp = (p) => 36 + p * 13, enemyAtk = (p) => 12 + p * 3.7;
  function makeEnemies(game, power, foe, stronghold, count) {
    const police = foe === 'police', n = count || (police ? clamp(2 + Math.floor(power / 3), 2, 5) : headcount(power)), hp = enemyHp(power), atk = enemyAtk(power), out = [];
    for (let i = 0; i < n; i++) {
      let k = pick(['gunman', 'gunman', 'runner', 'shotgun']);
      if (i === 0 && power >= 4) k = 'captain'; if (i === 0 && stronghold) k = 'boss'; if (power <= 2) k = i ? 'runner' : 'gunman';
      if (police) k = i === 0 && power >= 3 ? 'sergeant' : power >= 5 && i % 2 ? 'tactical' : 'officer';
      const E = ENEMY[k], h = Math.round(hp * E.hp * rnd(0.93, 1.07));
      out.push({ id: 'e' + i, side: 'them', kind: k, name: k === 'boss' ? NPCs.RIVALS[foe].nickname : E.name, hp: h, max: h, atk: atk * E.atk, dodge: E.dodge, cover: i % 2 === 1, stun: 0, down: false, intent: null });
    }
    return out;
  }

  function attackBlocker(game, districtId) {
    const f = findDistrict(game, districtId);
    if (!f) return 'Unknown ground.';
    if (f.d.owner === 'player') return 'You already hold it.';
    if (f.city !== game.world.currentCity) return `You need to be in ${f.city}.`;
    const l = districts(game, f.city);
    if (f.d.stronghold && l.filter((d) => d.owner === 'player').length < 2) return 'Take two districts here before you go for the stronghold.';
    return null;
  }

  /**
   * districtId: take or defend ground. skirmish: any other fight, from a corner
   * dispute to a convoy or the police, described by { kind, foe, name, power }.
   */
  function startBattle(game, { districtId, squad = [], defend = null, skirmish = null }) {
    const f = districtId && findDistrict(game, districtId), city = f ? f.city : game.world.currentCity;
    const src = skirmish || (defend ? { ...defend, kind: 'defend' } : { foe: f.d.owner, power: f.d.power, kind: 'attack' });
    const pool = getAvailableFighters(game, city), kit = arms(game);
    const us = [bossFighter(game), ...squad.slice(0, maxSquad(game)).map((id) => pool.find((s) => s.id === id)).filter(Boolean).map((s) => fighter(s, kit))];
    const b = { kind: src.kind, districtId: districtId || null, name: f ? f.d.name : src.name, city, foe: src.foe, power: src.power, defend: !!defend, skirmish, round: 1, us, them: makeEnemies(game, src.power, src.foe, !!f && f.d.stronghold && !defend, src.count), rally: 0, over: null };
    plan(b);
    game.battle = b;
    return b;
  }

  const up = (l) => l.filter((u) => !u.down);
  function plan(b) {
    const targets = up(b.us);
    up(b.them).forEach((e) => {
      if (e.stun) { e.intent = { type: 'stunned' }; return; }
      const weak = [...targets].sort((x, y) => x.hp - y.hp)[0], t = chance(0.35) ? weak : pick(targets), r = Math.random();
      const heavyOk = e.kind === 'shotgun' || e.kind === 'tactical' || e.kind === 'sergeant' || e.kind === 'captain' || e.kind === 'boss';
      if (heavyOk && (e.last !== 'heavy') && r < 0.42) e.intent = { type: 'heavy', target: t.id };
      else if (r > 0.82 && !e.cover) e.intent = { type: 'cover' };
      else e.intent = { type: 'shoot', target: t.id };
      e.last = e.intent.type;
    });
  }

  function hit(b, from, to, mult, { pierce, sure } = {}) {
    const acc = clamp(0.88 - to.dodge, 0.4, 0.97);
    if (!sure && !chance(acc)) return { target: to.id, miss: true, dmg: 0 };
    const crit = chance(0.1), dmg = Math.max(1, Math.round(from.atk * mult * rnd(0.87, 1.13) * (crit ? 1.5 : 1) * (to.cover && !pierce ? 0.5 : 1)));
    to.hp = Math.max(0, to.hp - dmg);
    if (!to.hp) { to.down = true; to.cover = false; }
    return { target: to.id, dmg, crit, down: to.down, covered: to.cover && !pierce };
  }

  /** What a move would do, for showing before the player commits. */
  function preview(b, unitId, move, targetId) {
    const u = b.us.find((x) => x.id === unitId), t = b.them.find((x) => x.id === targetId), r = b.rally ? 1.35 : 1;
    if (!u || !t) return null;
    const k = move === 'attack' ? 1 : { suppress: 0.7, ram: 1.6, firebomb: 0.7 }[specialOf(u).id];
    if (!k) return specialOf(u).id === 'buyoff' ? { chance: buyoffChance(u, t), cost: buyoffCost(b) } : null;
    const c = t.cover && !(move === 'special' && ['ram', 'firebomb'].includes(specialOf(u).id)) ? 0.5 : 1;
    return { lo: Math.round(u.atk * k * r * c * 0.87), hi: Math.round(u.atk * k * r * c * 1.13), chance: clamp(0.88 - t.dodge, 0.4, 0.97) };
  }
  const buyoffChance = (u, t) => (t.kind === 'boss' ? 0 : clamp(0.15 + (1 - t.hp / t.max) * 0.75 + u.lvl * 0.04, 0, 0.95));
  const buyoffCost = (b) => 300 + b.power * 350;

  /** One of yours acts. move: attack, cover or special. */
  function act(game, unitId, move, targetId) {
    const b = game.battle;
    if (!b || b.over) return fail('The fight is over.');
    const u = b.us.find((x) => x.id === unitId);
    if (!u || u.down || u.acted) return fail('They already moved.');
    const sp = specialOf(u), foes = up(b.them), t = b.them.find((x) => x.id === targetId && !x.down) || foes[0], k = b.rally ? 1.35 : 1, log = [];
    if (move === 'cover') { u.cover = true; log.push({ from: u.id, kind: 'cover', hits: [] }); }
    else if (move === 'special') {
      if (u.cd) return fail(`${sp.name} is ready in ${u.cd} ${u.cd === 1 ? 'round' : 'rounds'}.`);
      const e = { from: u.id, kind: sp.id, hits: [] };
      if (sp.id === 'rally') { b.rally = 1; }
      else if (sp.id === 'suppress') { const h = hit(b, u, t, 0.7 * k); e.hits.push(h); if (!h.miss && !t.down) { t.stun = 1; t.intent = { type: 'stunned' }; } }
      else if (sp.id === 'ram') { t.cover = false; e.hits.push(hit(b, u, t, 1.6 * k, { pierce: true })); }
      else if (sp.id === 'firebomb') foes.forEach((x) => e.hits.push(hit(b, u, x, 0.7 * k, { pierce: true, sure: true })));
      else if (sp.id === 'patch') { const a = b.us.find((x) => x.id === targetId && !x.down) || [...up(b.us)].sort((x, y) => x.hp / x.max - y.hp / y.max)[0], n = Math.min(a.max - a.hp, 34 + u.lvl * 9); a.hp += n; e.hits.push({ target: a.id, heal: n }); }
      else if (sp.id === 'buyoff') {
        const cost = buyoffCost(b);
        if (game.resources.cash < cost) return fail(`You need ${money(cost)} to make that offer.`);
        const yes = chance(buyoffChance(u, t));
        if (yes) { game.resources.cash -= cost; t.down = true; t.hp = 0; t.bought = true; }
        e.hits.push(yes ? { target: t.id, bought: true, down: true, cost } : { target: t.id, miss: true, refused: true });
      }
      u.cd = sp.cd + 1; log.push(e);
    } else { u.cover = false; log.push({ from: u.id, kind: 'shoot', hits: [hit(b, u, t, k)] }); }
    u.acted = true;
    if (!up(b.them).length) { b.over = 'won'; return { success: true, log, battle: b }; }
    if (up(b.us).every((x) => x.acted)) log.push(...enemyTurn(b));
    return { success: true, log, battle: b };
  }

  function enemyTurn(b) {
    const log = [{ kind: 'turn' }];
    up(b.them).forEach((e) => {
      if (b.over) return;
      if (e.stun) { e.stun = 0; log.push({ from: e.id, kind: 'stunned', hits: [] }); return; }
      const alive = up(b.us), t = alive.find((x) => x.id === e.intent.target) || pick(alive);
      if (e.intent.type === 'cover') { e.cover = true; log.push({ from: e.id, kind: 'cover', hits: [] }); return; }
      const heavy = e.intent.type === 'heavy'; if (heavy) e.cover = false;
      log.push({ from: e.id, kind: heavy ? 'heavy' : 'shoot', hits: [hit(b, e, t, heavy ? 1.75 : 0.85)] });
      if (!up(b.us).length) b.over = 'lost';
    });
    if (!b.over) {
      b.round += 1; b.rally = 0;
      b.us.forEach((u) => { u.acted = false; u.cover = false; if (u.cd) u.cd -= 1; });
      plan(b);
    }
    return log;
  }

  /** A sensible move for a unit, used by the auto button and by the tests. */
  function suggest(b, u) {
    const foes = up(b.them), sp = specialOf(u), k = b.rally ? 1.35 : 1, kill = foes.filter((e) => e.hp <= u.atk * k * 0.87 * (e.cover ? 0.5 : 1)).sort((x, y) => y.atk - x.atk)[0];
    const danger = foes.filter((e) => e.intent && e.intent.type === 'heavy').sort((x, y) => y.atk - x.atk)[0];
    if (!u.cd) {
      if (sp.id === 'rally' && up(b.us).length > 2 && foes.length > 1) return ['special', null];
      if (sp.id === 'suppress' && danger && !(kill === danger)) return ['special', danger.id];
      if (sp.id === 'firebomb' && foes.length > 1) return ['special', null];
      if (sp.id === 'patch') { const a = [...up(b.us)].sort((x, y) => x.hp / x.max - y.hp / y.max)[0]; if (a.hp / a.max < 0.6) return ['special', a.id]; }
      if (sp.id === 'ram' && !kill) return ['special', [...foes].sort((x, y) => (y.cover - x.cover) || y.atk - x.atk)[0].id];
      if (sp.id === 'buyoff') { const t = [...foes].filter((e) => e.kind !== 'boss' && e.hp / e.max < 0.5).sort((x, y) => y.hp - x.hp)[0]; if (t && !kill) return ['special', t.id]; }
    }
    if (kill) return ['attack', kill.id];
    const aimed = foes.filter((e) => e.intent && e.intent.target === u.id);
    if (u.hp / u.max < 0.35 && aimed.length) return ['cover', null];
    return ['attack', [...foes].sort((x, y) => x.hp * (x.cover ? 2 : 1) - y.hp * (y.cover ? 2 : 1))[0].id];
  }

  /** Settle up once the shooting stops. Returns what changed. */
  function finishBattle(game, retreat) {
    const b = game.battle; if (!b) return null;
    const c = state(game), city = b.city, d = b.districtId ? findDistrict(game, b.districtId).d : null, won = b.over === 'won' && !retreat, police = b.foe === 'police';
    const out = { kind: b.kind, skirmish: b.skirmish, won, retreat: !!retreat, name: b.name, city, foe: b.foe, defend: b.defend, lines: [], xp: 0, rep: 0 };
    const add = (text, good) => out.lines.push({ text, good });
    b.us.forEach((u) => {
      const s = soldier(game, u.id); if (!s) return;
      if (u.down) {
        if (!won && !retreat && chance(0.25)) { c.roster.splice(c.roster.indexOf(s), 1); c.fallen.push({ name: s.name, role: s.role, lvl: s.lvl, day: game.world.day, where: b.name }); add(`${s.name} didn't make it.`, false); return; }
        s.hurt = randInt(2, 3); add(`${s.name} is laid up for ${s.hurt} days.`, false);
      }
      if (gain(s, won ? 24 + b.power * 5 : 10)) add(`${s.name} is now level ${s.lvl}.`, true);
      if (won) s.loyalty = Math.min(100, s.loyalty + 4);
    });
    const you = b.us[0], lost = Math.round((1 - you.hp / you.max) * (won ? 22 : 34));
    if (lost > 0) { game.character.health = Math.max(5, game.character.health - lost); add(`You lost ${lost} health.`, false); }
    if (won) {
      const loot = police ? 0 : Math.round((900 + b.power * 1100) * rnd(0.8, 1.25)); if (loot) { game.resources.cash += loot; add(`${money(loot)} taken from the scene.`, true); }
      c.wars.won += 1; out.xp = 45 + b.power * 22; out.rep = 18 + b.power * 9;
      if (d && !b.defend) {
        d.owner = 'player'; (game.territory[city] ||= []).push(d.id); add(`${d.name} is yours. ${money(d.income)} a day.`, true); out.captured = d.name;
        if (isPlaza(game, city)) { out.plaza = city; out.rep += 80; add(`You hold all of ${city}. Dealers there sell 25% more.`, true); }
        if (b.foe && strongholdsOf(game, b.foe) === 0 && alive(game, b.foe)) {
          NPCs.ensureNPCState(game); (game.npcState.rivals[b.foe] ||= {}).alive = false; out.broken = b.foe; out.rep += 200; out.xp += 300;
          // What is left of them folds: weaker, but still in your way.
          Object.values(c.districts).flat().forEach((x) => { if (x.owner === b.foe) x.power = Math.max(1, x.power - 2); });
          add(`${CARTELS[b.foe].name} is finished. Nobody answers their phones.`, true);
        }
      }
      Core.adjustHeat(game, city, police ? 14 + b.power * 2 : 6 + b.power * 0.8);
      if (police) { const fed = 3 + b.power; Core.adjustFederal(game, fed); out.rep = Math.round(out.rep * 1.6); add(`Shooting at police is remembered. Federal heat +${fed}.`, false); }
    } else {
      c.wars.lost += 1; Core.adjustHeat(game, city, 5);
      if (b.defend) { lose(game, d, city, b.foe); add(police ? `The site in ${d.name} is gone.` : `${d.name} is gone.`, false); }
      else if (police) {
        const fine = Math.round(game.resources.cash * 0.3), held = Object.keys(game.inventory.drugs);
        game.resources.cash -= fine; if (!retreat) { held.forEach((x) => Economy.removeDrugs(game, x, Economy.getQty(game, x))); add(`Booked and bailed. ${money(fine)} and everything you were carrying.`, false); } else { game.resources.cash += fine; }
      } else if (!retreat) { const cut = Math.round(game.resources.cash * 0.12); if (cut) { game.resources.cash -= cut; add(`They took ${money(cut)} off you.`, false); } game.reputation = Math.max(0, game.reputation - 15); }
    }
    if (b.skirmish && window.Ladder) { const l = window.Ladder.settleSkirmish(game, b.skirmish, won); if (l) out.lines.unshift(l); }
    game.battle = null;
    return out;
  }

  /** Attack odds label from raw strength, before committing. */
  function estimate(game, power, squad, foe, count) {
    const pool = getAvailableFighters(game), us = [bossFighter(game), ...squad.map((id) => pool.find((s) => s.id === id))  .filter(Boolean).map((x) => fighter(x, arms(game)))];
    const s = us.reduce((a, u) => a + u.hp, 0) * us.reduce((a, u) => a + u.atk, 0);
    const n = count || (foe === 'police' ? clamp(2 + Math.floor(power / 3), 2, 5) : headcount(power)), k = foe === 'police' ? 1 : 1.1 + (power >= 4 ? 0.1 : 0) + (power >= 7 ? 0.12 : 0), r = s / ((n * enemyHp(power) * k) * (n * enemyAtk(power) * k));
    return r > 1.7 ? 'Easy' : r > 1.05 ? 'Favourable' : r > 0.68 ? 'Even' : r > 0.45 ? 'Hard' : 'Reckless';
  }

  /** Expected money and product per day, for the overview. */
  function forecast(game) {
    const c = state(game), w = c.roster.filter((s) => !s.hurt);
    const payroll = c.roster.reduce((a, s) => a + s.wage, 0), turf = ownedDistricts(game).reduce((a, d) => a + d.income, 0);
    let make = 0; w.forEach((s) => { const f = s.post && findDistrict(game, s.post); if (f && f.d.site && SITES[f.d.site].role === s.role) make += outputOf(s, f.d) * base(f.d.product); });
    const sell = w.filter((s) => s.role === 'dealer' && s.post).reduce((a, s) => a + dealerCap(s), 0);
    return { payroll, turf, make: Math.round(make), sell: Math.round(sell) };
  }
  const income = (game) => Math.round(ownedDistricts(game).reduce((a, d) => a + d.income, 0) * (state(game).rank === 3 ? 1.5 : 1));

  window.Cartel = {
    ROLES, TRAITS, CARTELS, SITES, SITE_MAX, maxSquad, addStash, takeStash, foeName, siteUpgradeCost, upgradeSite, productBlocker, supplyCost, prepare, newDay, districts, findDistrict, ownedDistricts, ownerOf, isPlaza, districtsHeldBy, strongholdsOf, alive, income,
    getRecruits, hire, dismiss, rosterCap, soldier, posted, postBlocker, assign, setRoute, buildSite, setProduct,
    stashCap, stashOf, stashUsed, store, collect, outputOf, dealerCap, haulCap, haulRisk, forecast, guardPower, holdChance, resolveRaid,
    getAvailableFighters, attackBlocker, startBattle, act, suggest, preview, specialOf, finishBattle, estimate
  };
})();
