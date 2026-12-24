// ============================================================
// Street Empire - The ladder
// Four rungs, each a different business:
//   Street       hand to hand on a corner, best price, tiny volume
//   Distributor  front product to street dealers, paid days later
//   Wholesaler   bulk lots and contracts, moved by armed convoy
//   Jefe         everyone below you pays
// Every rung has its own way of going wrong, and its own fight.
// ============================================================

(function () {
  'use strict';

  const { World, Economy, Core, Cartel } = window;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const rnd = (lo, hi) => lo + Math.random() * (hi - lo);
  const randInt = (lo, hi) => Math.floor(rnd(lo, hi + 1));
  const chance = (p) => Math.random() < p;
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const money = (n) => '$' + Math.round(n).toLocaleString();
  const fail = (message) => ({ success: false, message });
  const base = (d) => Economy.DRUGS[d].base;

  const RANKS = [
    { name: 'Corner', trade: 'Street', text: 'You sell hand to hand. Best price there is, a few units at a time.', squad: 4 },
    { name: 'Distributor', trade: 'Mid-level', text: 'You supply street dealers on credit and collect when it sells.', squad: 5 },
    { name: 'Wholesaler', trade: 'Wholesale', text: 'You buy and sell by the truckload. Convoys need guns.', squad: 6 },
    { name: 'Jefe', trade: 'The top', text: 'Your ground pays 50% more and you ride with the biggest crew in the country.', squad: 7 }
  ];
  const prepare = (game) => { const c = game.cartel; c.rank ??= 0; c.trade ||= { street: 0, mid: 0, bulk: 0 }; c.accounts ||= []; c.lots ||= {}; c.arms ??= 0; return c; };
  const rank = (game) => RANKS[prepare(game).rank];
  const broken = (game) => Object.keys(Cartel.CARTELS).filter((id) => !Cartel.alive(game, id)).length;

  /** What it takes to climb, as a checklist. */
  function requirements(game) {
    const c = prepare(game), land = Cartel.ownedDistricts(game).length;
    const item = (text, have, need, cash) => ({ text, have, need, cash: !!cash, done: have >= need });
    return [
      [item('Street sales', c.trade.street, 25000, true), item('Districts held', land, 1), item('People on payroll', c.roster.length, 3)],
      [item('Sold through dealers', c.trade.mid, 180000, true), item('Districts held', land, 4), item('Dealers supplied', c.accounts.filter((a) => a.paid > 0).length, 2)],
      [item('Wholesale volume', c.trade.bulk, 1200000, true), item('Districts held', land, 12), item('Rival cartels broken', broken(game), 1)]
    ][c.rank] || [];
  }
  function checkRank(game) {
    const c = prepare(game), need = requirements(game);
    if (!need.length || !need.every((r) => r.done)) return null;
    c.rank += 1; game.reputation += 60 * c.rank;
    return { type: 'promotion', rank: c.rank, ...RANKS[c.rank] };
  }

  // ---- Street: work a corner ---------------------------------------------

  const cornerCap = (game, drug) => Math.max(1, Math.round((3200 + game.character.level * 900 + game.character.stats.charisma * 260) / base(drug)));
  const cornerPrice = (game, drug) => Math.round(Economy.quoteMid(game, drug, game.world.currentCity) * 1.42 * (0.5 + Economy.getQuality(game, drug) / 200));

  function workCorner(game, drug) {
    const n = Math.min(cornerCap(game, drug), Economy.getQty(game, drug));
    if (!n) return fail(`You aren't carrying ${drug}.`);
    const unit = cornerPrice(game, drug), cost = Economy.getAvgCost(game, drug), total = unit * n, city = game.world.currentCity;
    Economy.removeDrugs(game, drug, n); Economy.absorb(game, city, drug, n * 0.5); game.resources.cash += total; game.stats.totalSold += n; game.stats.profitMade += total - cost * n;
    prepare(game).trade.street += total; Core.adjustHeat(game, city, 2.5);
    const r = { success: true, qty: n, revenue: total, profit: total - cost * n, message: `Sold ${n} ${drug} hand to hand for ${money(total)}.`, events: [] };
    const heat = game.heat.cities[city] || 0, mine = Cartel.districts(game, city)[0].owner === 'player';
    if (game.world.day > 1 && chance(0.06 + heat / 500)) r.events.push({ type: 'skirmish', kind: 'patrol', foe: 'police', name: 'Patrol on the corner', power: clamp(1 + Math.floor(game.character.level / 3), 1, 6), text: 'Two units roll up on your corner with the lights off. They want hands on the hood.' });
    else if (!mine && chance(0.16)) r.events.push({ type: 'skirmish', kind: 'corner', foe: Cartel.ownerOf(city), name: 'Corner dispute', power: clamp(Math.floor(game.character.level / 3), 1, 5), text: 'The people who usually work this corner want the money you just made.' });
    return r;
  }

  // ---- Mid-level: supply street dealers ------------------------------------

  const CREWS = 'Corner Store Eddie|Tall Paulie|Mama Tee|The Twins|Slim Ronnie|Doughnut|Aunt Bev|Chico Fast|Two Phones|Red Hat Ray|Lefty Gomez|Night Bus Nia|Barbershop Lou|Skate Park Jay|Old Man Fitz|Velvet Kim|Car Wash Kev|Lady Ro|Bingo|Professor Smalls|Nine Fingers|Laundry Lena|Big Dolores|Quiet Mike'.split('|');

  /** Independent dealers in a city. Two or three, and they stick around. */
  function getAccounts(game, city = game.world.currentCity) {
    const c = prepare(game);
    let l = c.accounts.filter((a) => a.city === city);
    if (!l.length) {
      const taken = c.accounts.map((a) => a.name), names = CREWS.filter((n) => !taken.includes(n)).sort(() => Math.random() - 0.5);
      l = [0, 1, 2].slice(0, randInt(2, 3)).map((i) => ({ id: `${city}-${i}`, city, name: names[i % names.length], size: Math.round(rnd(9, 22)) * 1000, honest: rnd(0.7, 0.95), trust: 0, paid: 0, owes: 0, due: 0, held: null }));
      c.accounts.push(...l);
    }
    return l;
  }
  const creditLine = (a) => Math.round(a.size * (1 + a.trust * 0.55));
  const dealerPrice = (game, drug) => Math.round(Economy.quoteMid(game, drug, game.world.currentCity) * 1.08 * (0.5 + Economy.getQuality(game, drug) / 200));

  function front(game, id, drug, qty) {
    const c = prepare(game), a = c.accounts.find((x) => x.id === id);
    if (c.rank < 1) return fail('Make Distributor first.');
    if (!a || a.city !== game.world.currentCity) return fail('They are not in this city.');
    if (a.owes) return fail(`${a.name} still owes you ${money(a.owes)}.`);
    const unit = dealerPrice(game, drug), n = Math.min(Math.floor(qty), Economy.getQty(game, drug), Math.max(1, Math.floor(creditLine(a) / unit)));
    if (!(n > 0)) return fail(`You aren't carrying ${drug}.`);
    const cost = Economy.getAvgCost(game, drug) * n;
    Economy.removeDrugs(game, drug, n); Economy.absorb(game, a.city, drug, n * 0.4);
    a.owes = unit * n; a.cost = cost; a.due = game.world.day + randInt(1, 2); a.held = `${n} ${drug}`; a.short = 0;
    return { success: true, message: `${a.name} took ${n} ${drug}. ${money(a.owes)} due day ${a.due}.` };
  }

  /** Lean on a dealer who came up short. Winning gets it all, plus respect. */
  function collectDebt(game, id) {
    const a = prepare(game).accounts.find((x) => x.id === id);
    if (!a || !a.short) return fail('Nothing to collect.');
    if (a.city !== game.world.currentCity) return fail(`${a.name} is in ${a.city}.`);
    return { success: true, message: '', skirmish: { type: 'skirmish', kind: 'collect', foe: Cartel.ownerOf(a.city), name: `Collecting from ${a.name}`, power: clamp(1 + Math.floor(a.owes / 22000), 1, 7), account: id, text: `${a.name} has your ${money(a.owes)} and a few friends who think you should forget about it.` } };
  }
  function forgive(game, id) {
    const a = prepare(game).accounts.find((x) => x.id === id);
    if (!a || !a.short) return fail('Nothing to write off.');
    Object.assign(a, { owes: 0, short: 0, held: null, trust: Math.max(0, a.trust - 1) });
    return { success: true, message: `You let ${a.name} off. Word will get around.` };
  }

  // ---- Wholesale: lots, contracts, convoys --------------------------------

  /** Today's bulk board: what is for sale here, and who is buying anywhere. */
  function getBoard(game) {
    const c = prepare(game), day = game.world.day, city = game.world.currentCity, key = 'b' + day, scale = 1 + game.character.level / 9;
    if (!c.lots[key]) {
      const old = Object.values(c.lots).flat().filter((l) => l.accepted && l.expires >= day); c.lots = { kept: old };
      c.lots[key] = [0, 1, 2, 3].map((i) => { const drug = pick(Economy.DRUG_NAMES), to = World.CITIES[randInt(0, World.CITIES.length - 1)].name; Economy.ensureMarket(game, to);
        const unit = Math.round(Economy.quoteMid(game, drug, to, true) * rnd(0.9, 1.05)), qty = Math.max(4, Math.round(rnd(60000, 190000) * scale / base(drug)));
        return { id: `${day}-s${i}`, side: 'sell', drug, qty, unit, city: to, expires: day + randInt(3, 5) }; });
    }
    const bk = `${key}-${city}`;
    if (!c.lots[bk]) c.lots[bk] = [0, 1, 2].map((i) => { const drug = pick(Economy.DRUG_NAMES.filter((d) => !Economy.DRUGS[d].crafted)), qty = Math.max(4, Math.round(rnd(45000, 170000) * scale / base(drug)));
      return { id: `${day}-${city}-b${i}`, side: 'buy', drug, qty, unit: Math.round(Economy.quoteMid(game, drug, city, true) * rnd(0.55, 0.68)), city, quality: randInt(84, 98) }; });
    return { buy: c.lots[bk], sell: [...(c.lots.kept || []), ...c.lots[key]].filter((l) => !l.done) };
  }

  function buyLot(game, id) {
    if (prepare(game).rank < 2) return fail('Make Wholesaler first.');
    const { buy } = getBoard(game), l = buy.find((x) => x.id === id);
    if (!l) return fail('That lot is gone.');
    const room = Cartel.stashCap(game, l.city) - Cartel.stashUsed(game, l.city), total = l.qty * l.unit;
    if (!Cartel.stashCap(game, l.city)) return fail(`You need ground in ${l.city} to take delivery.`);
    if (room < l.qty) return fail(`The ${l.city} stash has room for ${room}.`);
    if (game.resources.cash < total) return fail(`You need ${money(total)}.`);
    game.resources.cash -= total; Cartel.addStash(game, l.city, l.drug, l.qty, l.quality, l.unit); Economy.absorb(game, l.city, l.drug, -l.qty * 0.15);
    buy.splice(buy.indexOf(l), 1); game.stats.totalBought += l.qty; prepare(game).trade.bulk += total; Core.adjustHeat(game, l.city, 4);
    return { success: true, message: `${l.qty} ${l.drug} landed in the ${l.city} stash for ${money(total)}.` };
  }

  /** Where a contract could be filled from. */
  const sources = (game, lot) => Object.keys(Cartel.prepare(game).stash).filter((c) => (Cartel.stashOf(game, c)[lot.drug] || { qty: 0 }).qty >= lot.qty);

  /** Send it. Same-city handovers are quiet; the road is where people get hit. */
  function sendConvoy(game, id, from) {
    if (prepare(game).rank < 2) return fail('Make Wholesaler first.');
    const lot = getBoard(game).sell.find((x) => x.id === id);
    if (!lot) return fail('That buyer moved on.');
    if (!sources(game, lot).includes(from)) return fail(`No stash holds ${lot.qty} ${lot.drug}.`);
    const { quality, cost } = Cartel.stashOf(game, from)[lot.drug];
    Cartel.takeStash(game, from, lot.drug, lot.qty); lot.done = true;
    const pay = Math.round(lot.qty * lot.unit * (0.55 + quality / 222)), run = { lot: { ...lot }, from, pay, cost: cost * lot.qty };
    const p = convoyRisk(game, lot, from);
    if (from === lot.city || !chance(p)) return deliver(game, run);
    const police = chance(0.45), power = clamp(3 + Math.floor(pay / 70000) + Math.floor(game.character.level / 4), 3, 10);
    return { success: true, message: '', skirmish: { type: 'skirmish', kind: 'convoy', foe: police ? 'police' : pick(Object.keys(Cartel.CARTELS).filter((x) => Cartel.alive(game, x)).concat('police')), name: police ? 'Roadblock' : 'Hijack', power, run,
      text: police ? `Spike strips and four cruisers across the road out of ${from}. ${money(pay)} of product is in the back.` : `Two trucks box in the convoy outside ${from}. They want the load.` } };
  }
  const convoyRisk = (game, lot, from) => (from === lot.city ? 0 : clamp(0.42 - game.cartel.roster.filter((s) => s.role === 'hauler' && !s.hurt).reduce((a, s) => a + 0.02 + s.lvl * 0.012, 0) + (game.heat.cities[from] || 0) / 500, 0.12, 0.65));

  function deliver(game, run) {
    game.resources.cash += run.pay; prepare(game).trade.bulk += run.pay; game.stats.totalSold += run.lot.qty; game.stats.profitMade += run.pay - run.cost; Core.adjustFederal(game, 1.5);
    return { success: true, qty: run.lot.qty, revenue: run.pay, profit: run.pay - run.cost, message: `${run.lot.qty} ${run.lot.drug} delivered to ${run.lot.city} for ${money(run.pay)}.` };
  }

  // ---- Guns ---------------------------------------------------------------

  const ARMS = [
    { name: 'Handguns', cost: 0, text: 'Whatever people brought with them.' },
    { name: 'Shotguns', cost: 15000, text: 'Crew damage and health +12%.' },
    { name: 'Rifles', cost: 55000, text: 'Crew damage and health +26%.' },
    { name: 'Rifles and plates', cost: 150000, text: 'Crew damage and health +42%. Better kit than the police.' }
  ];
  const armsBonus = (game) => [1, 1.12, 1.26, 1.42][(game.cartel && game.cartel.arms) || 0];
  function upgradeArms(game) {
    const c = prepare(game), next = ARMS[c.arms + 1];
    if (!next) return fail('There is nothing better to buy.');
    if (game.resources.cash < next.cost) return fail(`You need ${money(next.cost)}.`);
    game.resources.cash -= next.cost; c.arms += 1;
    return { success: true, message: `Your crew now carries ${next.name.toLowerCase()}.` };
  }

  // ---- Each morning --------------------------------------------------------

  function newDay(game) {
    const c = prepare(game), lines = [];
    c.accounts.filter((a) => a.owes && !a.short && a.due <= game.world.day).forEach((a) => {
      if (chance(a.honest + a.trust * 0.02)) {
        game.resources.cash += a.owes; c.trade.mid += a.owes; a.paid += a.owes; game.stats.profitMade += a.owes - (a.cost || 0);
        lines.push({ text: `${a.name} paid up in ${a.city}`, good: true, amount: a.owes }); a.trust = Math.min(6, a.trust + 1); a.owes = 0; a.held = null;
      } else { a.short = 1; lines.push({ text: `${a.name} in ${a.city} is ducking you. ${money(a.owes)} outstanding.`, good: false }); }
    });
    return lines;
  }

  /** What winning or losing a rung's fight means. Called when a skirmish ends. */
  function settleSkirmish(game, sk, won) {
    const c = prepare(game);
    if (sk.kind === 'collect') {
      const a = c.accounts.find((x) => x.id === sk.account);
      if (won) { const owed = a.owes; game.resources.cash += owed; c.trade.mid += owed; a.paid += owed; Object.assign(a, { owes: 0, short: 0, held: null, honest: 0.97 }); return { text: `${a.name} paid the full ${money(owed)} and will not be late again.`, good: true }; }
      Object.assign(a, { owes: 0, short: 0, held: null, trust: 0 }); return { text: `${a.name} keeps your money.`, good: false };
    }
    if (sk.kind === 'convoy') { if (won) return { text: deliver(game, sk.run).message, good: true }; return { text: `The load is gone. ${sk.run.lot.qty} ${sk.run.lot.drug}.`, good: false }; }
    if (sk.kind === 'corner') return won ? { text: 'The corner is quiet. They will not be back tonight.', good: true } : { text: 'You are not welcome on that corner.', good: false };
    return won ? { text: 'You got clear before the next unit arrived.', good: true } : null;
  }

  window.Ladder = { RANKS, ARMS, prepare, rank, requirements, checkRank, cornerCap, cornerPrice, workCorner, getAccounts, creditLine, dealerPrice, front, collectDebt, forgive, getBoard, buyLot, sources, sendConvoy, convoyRisk, armsBonus, upgradeArms, newDay, settleSkirmish };
})();
