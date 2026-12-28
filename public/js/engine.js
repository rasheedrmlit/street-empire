// ============================================================
// Street Empire - Turn engine
// The one place where time passes. Every player action and every
// consequence goes through here; the UI only draws the results.
//
// Actions return { success, message, events? }. `events` is an ordered
// queue of things the player must see: { type, ... }.
// ============================================================

(function () {
  'use strict';

  const { Core, World, Economy, Combat, NPCs, Story, Progression, Phone, Cartel, Ladder } = window;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const randInt = (lo, hi) => Math.floor(Math.random() * (hi - lo + 1)) + lo;
  const chance = (p) => Math.random() < p;
  const money = (n) => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString();
  const fail = (message) => ({ success: false, message });
  const crewHas = (game, role) => game.crew.some((c) => c.role === role && c.alive);
  const gearHas = (game, id) => game.inventory.gear.some((g) => g.id === id);

  // ---- Lifecycle --------------------------------------------------------

  function newGame(name, backstory, cartelName) {
    const game = Core.createGame(name, backstory);
    prepare(game);
    if (cartelName) game.cartel.name = cartelName;
    game.world.moves = maxMoves(game);
    Phone.sendMessage(game, 'shark_intro', { debt: game.resources.debt.toLocaleString() });
    Core.saveGame(game);
    return game;
  }

  function newGamePlus(prev, name, backstory, cartelName) {
    const p = Progression.calculatePrestige(prev);
    Progression.startNewGamePlus(prev);
    const game = newGame(name, backstory, cartelName);
    game.prestige = p.newPrestige;
    game.prestigeTitle = p.title;
    game.resources.cash += p.rewards.cashCarryOver;
    game.resources.debt = Math.max(game.resources.debt, p.penalties.startingDebt);
    game.progression.skillPoints = p.rewards.bonusSkillPoints;
    game.progression.achievements = p.rewards.achievements;
    Core.saveGame(game);
    return game;
  }

  function loadGame() {
    const game = Core.loadGame();
    if (!game || game.gameOver) return null;
    prepare(game);
    return game;
  }

  /** Fill in anything a fresh or older game is missing. */
  function prepare(game) {
    game.progression = Object.assign({ perks: [], upgrades: [], achievements: [], skillPoints: 0 }, game.progression);
    game.safeHouses ||= {}; game.businesses ||= []; game.orders ||= []; game.properties ||= [];
    game.stats.healthNeverBelow50 ??= true;
    Cartel.prepare(game); Ladder.prepare(game);
    Progression.checkTierUnlocks(game);
    refresh(game);
    const credit = Economy.upgradeSave(game); if (credit) game.marketCredit = credit;
    // Reloading must not reroll the market.
    Economy.generatePrices(game);
  }

  function refresh(game) {
    game.inventoryLimit = Progression.getInventoryLimit(game);
    game.character.maxHealth = 100 + (game.character.stats.stamina - 5) * 5;
    game.character.health = clamp(game.character.health, 0, game.character.maxHealth);
  }

  const maxMoves = (game) => (game.character.stats.stamina >= 10 ? 4 : 3);

  function useMove(game) {
    if (game.world.moves <= 0) return false;
    game.world.moves -= 1;
    return true;
  }
  const NO_MOVES = "You've done all you can this part of the day. Move the clock on.";

  // ---- XP, rep, achievements -------------------------------------------

  function award(game, { xp = 0, rep = 0 }) {
    const events = [];
    if (xp > 0) {
      const mult = 1 + (game.prestige || 0) * 0.25, before = game.character.level;
      const r = Core.addXP(game, Math.round(xp * mult));
      if (r.leveledUp) {
        game.progression.skillPoints += r.newLevel - before;
        events.push({ type: 'levelup', level: r.newLevel });
      }
    }
    if (rep) game.reputation = game.reputation + rep;
    const tier = Progression.checkTierUnlocks(game);
    if (tier && rep > 0) events.push({ type: 'rank', tier: tier.newTier });
    return events;
  }

  function checkMilestones(game) {
    if (game.character.health < 50) game.stats.healthNeverBelow50 = false;
    return Progression.checkAchievements(game).map((a) => ({ type: 'achievement', name: a.name, description: a.description }));
  }

  /** Wrap up any action: milestones, death, autosave. */
  function settle(game, result) {
    refresh(game);
    result.events = [...(result.events || []), ...checkMilestones(game)];
    if (!game.gameOver) { const up = Ladder.checkRank(game); if (up) result.events.push(up); }
    if (game.character.health <= 0 && !game.gameOver) result.events.push(finish(game, 'dead'));
    Core.saveGame(game);
    return result;
  }

  // ---- Weather and risk -------------------------------------------------

  const CLIMATE = { // odds of [cloudy, rain, fog, storm]; the rest is clear
    Miami: [0.2, 0.16, 0, 0.08], 'New York': [0.3, 0.2, 0.05, 0.03], 'Los Angeles': [0.15, 0.04, 0.12, 0],
    Chicago: [0.32, 0.18, 0.06, 0.06], Houston: [0.25, 0.2, 0.05, 0.08], Detroit: [0.35, 0.2, 0.08, 0.03],
    Atlanta: [0.25, 0.2, 0.05, 0.06], Philadelphia: [0.3, 0.2, 0.06, 0.03], 'Las Vegas': [0.12, 0.03, 0, 0.01],
    Seattle: [0.33, 0.38, 0.12, 0.01], Denver: [0.2, 0.1, 0.03, 0.05], Phoenix: [0.08, 0.03, 0, 0.03]
  };

  function hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13;
    return (h >>> 0) / 4294967296;
  }

  /** Same city, same part of the day, same weather. Storm warnings override it. */
  function getWeather(game) {
    if (game.travelBlocked > 0 && game.world.currentCity === 'Miami') return 'storm';
    const c = CLIMATE[game.world.currentCity] || [0.2, 0.1, 0.05, 0.02];
    let r = hash(`${game.createdAt}|${game.world.currentCity}|${game.world.day}|${game.world.period >> 1}`);
    const kinds = ['cloudy', 'rain', 'fog', 'storm'];
    for (let i = 0; i < 4; i++) { if (r < c[i]) return kinds[i]; r -= c[i]; }
    return 'clear';
  }

  /** Chance the police stop you in the next period, 0-1. Shown to scanner owners. */
  function policeRisk(game) {
    const heat = game.heat.cities[game.world.currentCity] || 0;
    if (heat < 12) return 0;
    let p = 0.02 + (heat / 100) * 0.34 + (game.heat.federal / 100) * 0.08;
    p *= 0.6 + 0.4 * Math.min(1, Core.getInventoryCount(game) / 60);
    const w = getWeather(game);
    if (w === 'rain' || w === 'storm' || w === 'fog') p *= 0.75;
    if (crewHas(game, 'lookout')) p *= 0.7;
    if (gearHas(game, 'fake_id')) p *= 0.9;
    if (Progression.hasPerk(game, 'inside_man')) p *= 0.5;
    return clamp(p * (1 + (game.prestige || 0) * 0.15), 0, 0.6);
  }

  // ---- The clock --------------------------------------------------------

  function endPeriod(game, opts = {}) {
    const events = [], day = game.world.day;
    Core.advancePeriod(game);
    game.world.moves = maxMoves(game);
    if (game.travelBlocked > 0) game.travelBlocked -= 1;
    if (game.world.day !== day) events.push(...newDay(game));
    Economy.tickMarkets(game);

    // Places close; you end up back on the street.
    const loc = World.getLocationById(game.world.currentLocation);
    if (loc && World.getLocationLock(game, loc)) {
      game.world.currentLocation = null;
      game.locationPriceModifier = 1;
      Economy.generatePrices(game);
      events.push({ type: 'notice', text: `${loc.name} closed for now. You're back on the street.` });
    }

    const paid = settleDebt(game);
    if (paid) events.push(paid);
    if (game.gameOver) return settle(game, { success: true, events });

    const beats = Story.checkStoryBeats(game);
    beats.forEach((beat) => events.push(beatEvent(game, beat)));

    // At most one interruption per period, and none on top of a story scene.
    if (!beats.length) {
      const enc = rollEncounter(game, opts.travelling);
      if (enc) events.push({ type: 'encounter', encounter: enc });
      else if (!opts.travelling) {
        const d = chance(0.6) ? Story.triggerMoralDilemma(game) : null;
        if (d) events.push({ type: 'dilemma', dilemma: d });
        else if (chance(0.45)) {
          const ev = Story.rollRandomEvent(game);
          if (ev) { absorbStoryFlags(game, ev); events.push({ type: 'event', event: ev }); }
        }
      }
    }

    const order = Economy.maybeCreateOrder(game);
    if (order) Phone.sendCustomMessage(game, order.who, `Need ${order.qty} ${order.drug} in ${order.city} by day ${order.expires}. Paying ${money(order.unit)} each.`, 'tip', '');
    if (gearHas(game, 'burner_phone') && chance(0.22)) sendIntel(game);
    Phone.checkAutoMessages(game);
    return settle(game, { success: true, events });
  }

  function newDay(game) {
    const lines = [];
    const add = (text, good, amount) => lines.push({ text, good, amount });

    if (game.resources.debt > 0) add(`Viktor's interest at ${Math.round(game.resources.debtInterestRate * 100)}%. You owe ${money(game.resources.debt)}.`, false);

    const wages = NPCs.payCrew(game);
    if (wages.totalPaid) add('Crew wages', false, -wages.totalPaid);
    wages.messages.forEach((m) => add(m, false));
    NPCs.checkBetrayals(game).forEach((b) => add(b.message, false));
    if (game.crew.some((c) => c.id === 'patches' && c.alive) && game.character.health < game.character.maxHealth) {
      game.character.health = Math.min(game.character.maxHealth, game.character.health + 25);
      add('Patches stitched you up. +25 health.', true);
    }

    const cartel = Cartel.newDay(game);
    lines.push(...cartel.lines, ...Ladder.newDay(game));
    let turf = Cartel.income(game);
    if (turf) {
      if (Progression.hasPerk(game, 'warlord')) turf *= 2;
      if (game.crew.some((c) => c.id === 'smooth' && c.alive)) turf *= 1.3;
      turf = Math.round(turf);
      game.resources.cash += turf;
      add('Street tax from your ground', true, turf);
    }

    const biz = World.getBusinessIncome(game);
    if (biz) { game.resources.bank += biz; add('Business takings, banked', true, biz); }
    Object.keys(game.safeHouses).forEach((city) => {
      const raid = World.checkSafeHouseRaid(game, city);
      if (raid) add(raid.msg, false);
    });
    Economy.processDayEnd(game).forEach((r) => add(r.message, false));
    NPCs.updateRivals(game).forEach((m) => add(m, false));
    return [{ type: 'day', day: game.world.day, lines }, ...cartel.events];
  }

  /** Story events describe market shocks as flags; turn them into live state. */
  function absorbStoryFlags(game, ev) {
    const f = game.flags, city = game.world.currentCity;
    if (f._tempPriceMultiplier) {
      game.marketEvent = { city, multiplier: f._tempPriceMultiplier, periods: f._tempPriceDuration || 3, title: ev.title };
      const pct = Math.round((f._tempPriceMultiplier - 1) * 100);
      ev.changes.push({ text: `${city} prices ${pct > 0 ? '+' : ''}${pct}%`, good: null });
    }
    if (f._tempBuyMultiplier) {
      game.buyDeal = { city, multiplier: 0.8, periods: f._tempBuyDuration || 3 };
      ev.changes.push({ text: `Buy prices in ${city} -20%`, good: true });
    }
    if (f._travelBlocked) {
      game.travelBlocked = f._travelBlockedDuration || 3;
      ev.changes.push({ text: 'No way out of town for a day', good: false });
    }
    if (f._hotTip) { const t = sendIntel(game, true); ev.changes.push({ text: t, good: true }); }
    ['_tempPriceMultiplier', '_tempPriceDuration', '_tempBuyMultiplier', '_tempBuyDuration', '_travelBlocked', '_travelBlockedDuration',
      '_hotTip', '_hotTipCity', '_newSupplier', '_newSupplierCity', '_lastEventOutcome'].forEach((k) => delete f[k]);
    Economy.generatePrices(game);
  }

  /** A real tip: look at another city's actual market and report its best angle. */
  function sendIntel(game, silent) {
    const here = game.world.currentCity;
    const others = World.CITIES.map((c) => c.name).filter((c) => c !== here);
    const city = others[randInt(0, others.length - 1)];
    Economy.ensureMarket(game, city);
    const prices = {};
    let best = null;
    Economy.DRUG_NAMES.forEach((d) => {
      prices[d] = Math.round(Economy.quoteMid(game, d, city, true));
      if (Economy.DRUGS[d].crafted) return;
      const gap = prices[d] / Economy.quoteMid(game, d, here, true);
      const score = Math.max(gap, 1 / gap);
      if (!best || score > best.score) best = { d, gap, score };
    });
    game.intel[city] = { day: game.world.day, prices };
    const text = best.gap > 1
      ? `${best.d} is going for ${money(prices[best.d])} in ${city}. That's ${Math.round((best.gap - 1) * 100)}% over here.`
      : `${best.d} is down to ${money(prices[best.d])} in ${city}. That's ${Math.round((1 - best.gap) * 100)}% under here.`;
    if (!silent) Phone.sendCustomMessage(game, 'Street Intel', text, 'tip', '');
    return text;
  }

  /** There is no deadline: the story moves on whenever Viktor is paid in full. */
  function settleDebt(game) {
    if (game.world.phase !== 1 || game.resources.debt > 0) return null;
    game.world.phase = 2;
    game.stats.phase1Complete = true;
    const beat = Story.STORY_BEATS.find((b) => b.id === 'phase2_opening');
    Story.applyStoryBeat(game, beat);
    return { type: 'beat', id: beat.id, title: beat.title, messages: beat.messages, choices: null };
  }

  function beatEvent(game, beat) {
    if (!beat.choices) {
      Story.applyStoryBeat(game, beat);
      return { type: 'beat', id: beat.id, title: beat.title, messages: beat.messages, choices: null };
    }
    beat.effect(game); // marks it as seen even if the player reloads mid-scene
    return { type: 'beat', id: beat.id, title: beat.title, messages: beat.messages,
      choices: beat.choices.map((c, index) => ({ index, text: c.text, locked: !!(c.condition && !c.condition(game)) })) };
  }

  function chooseBeat(game, id, index) {
    const beat = Story.STORY_BEATS.find((b) => b.id === id), c = beat && beat.choices[index];
    if (!c || (c.condition && !c.condition(game))) return fail("You can't do that.");
    c.effect(game);
    return settle(game, { success: true, message: '' });
  }

  function chooseDilemma(game, id, index) {
    Story.resolveDilemma(game, id, index);
    game.resources.cash = Math.max(0, game.resources.cash);
    return settle(game, { success: true, message: '', events: award(game, { xp: 20 }) });
  }

  // ---- Encounters -------------------------------------------------------

  function rollEncounter(game, travelling) {
    if (chance(policeRisk(game))) return Combat.generateEncounter(game, 'heat');
    const day = game.world.day, debt = game.resources.debt;
    if (debt > 0 && day > 12 && debt > 15000 && chance(0.05)) return Combat.generateEncounter(game, 'debt');
    if (day <= 2) return null;
    let p = travelling ? 0.5 : 0.3;
    if (travelling && game.crew.some((c) => c.id === 'switchback' && c.alive)) p *= 0.5;
    if (crewHas(game, 'lookout')) p *= 0.7;
    return chance(p) ? Combat.generateEncounter(game, travelling ? 'travel' : 'location') : null;
  }

  const POLICE = ['police_bust', 'dea_raid'];

  function actOnEncounter(game, enc, action, forced) {
    const r = Combat.resolveEncounter(game, enc, action, forced);
    if (r.blocked) return { success: false, blocked: true, message: r.narrative, narrative: r.narrative, consequences: {}, events: [] };
    const s = game.stats;
    if (r.success) {
      s.encountersWon += 1;
      s.encounterWinStreak = (s.encounterWinStreak || 0) + 1;
      if (action === 'fight') s.fightsWon = (s.fightsWon || 0) + 1;
      if (action === 'bluff') s.bluffsSucceeded = (s.bluffsSucceeded || 0) + 1;
      if (POLICE.includes(enc.type) && action !== 'bribe') s.policeEscapes = (s.policeEscapes || 0) + 1;
    } else { s.encountersLost += 1; s.encounterWinStreak = 0; }
    if (r.consequences.karmaChange) Core.adjustKarma(game, r.consequences.karmaChange);
    const rep = r.success ? (action === 'fight' ? 12 : 5) : -4;
    r.consequences.repChange = rep;
    const events = award(game, { xp: r.consequences.xpGained || 0, rep });
    Economy.generatePrices(game);
    return settle(game, Object.assign(r, { message: r.narrative, events }));
  }

  /** Round-based brawl. State lives on the encounter so the UI can redraw it. */
  function startFight(game, enc) {
    const hp = 26 + enc.enemy.strength * 9;
    enc.fight = { enemyHp: hp, enemyMax: hp, round: 1, focus: 0, log: [] };
    return enc.fight;
  }

  const MOVES = {
    strike: { label: 'Strike', acc: 0, dmg: 1, taken: 1, note: 'Steady' },
    allin:  { label: 'All in', acc: -14, dmg: 1.75, taken: 1.4, note: 'Hits hard, leaves you open' },
    cover:  { label: 'Cover up', acc: -8, dmg: 0.35, taken: 0.3, note: 'Next hit lands easier' }
  };

  const fightOdds = (game, enc, move) =>
    clamp(Combat.calculateFightChance(game, enc.enemy) * 0.75 + 20 + MOVES[move].acc + enc.fight.focus, 12, 95);

  function fightRound(game, enc, move) {
    const f = enc.fight, m = MOVES[move], w = Combat.getEquippedWeapon(game);
    const hit = Math.random() * 100 < fightOdds(game, enc, move);
    let dealt = 0;
    if (hit) {
      dealt = Math.round((9 + w.damage * 1.9 + game.character.stats.intimidation * 0.7 + randInt(0, 7)) * m.dmg);
      if (game.crew.some((c) => c.id === 'tigre' && c.alive) && chance(0.12)) dealt = f.enemyHp;
    }
    f.enemyHp = Math.max(0, f.enemyHp - dealt);
    f.focus = move === 'cover' ? 22 : 0;
    let taken = 0;
    if (f.enemyHp > 0 && Math.random() < 0.72) taken = Combat.hurt(game, (3 + enc.enemy.strength * 1.25 + randInt(0, 6)) * m.taken);
    f.round += 1;
    const out = { hit, dealt, taken, weapon: w.id, done: false };
    if (f.enemyHp <= 0) { out.done = true; out.result = actOnEncounter(game, enc, 'fight', true); }
    else if (game.character.health <= 0) {
      out.done = true;
      if (POLICE.includes(enc.type)) { // arrested, not killed
        game.character.health = 8;
        out.result = actOnEncounter(game, enc, 'fight', false);
      } else out.result = settle(game, { success: false, narrative: `${enc.enemy.name} puts you down, and nobody on this street calls it in.`, consequences: {}, events: [] });
    }
    return out;
  }

  /** Break off a fight: a clean getaway or a parting shot. */
  function fleeFight(game, enc) {
    if (Math.random() * 100 < Combat.calculateRunChance(game, enc.enemy)) return { done: true, result: actOnEncounter(game, enc, 'run', true) };
    const taken = Combat.hurt(game, 4 + enc.enemy.strength + randInt(0, 6));
    if (game.character.health <= 0) {
      if (POLICE.includes(enc.type)) { game.character.health = 8; return { done: true, taken, result: actOnEncounter(game, enc, 'run', false) }; }
      return { done: true, taken, result: settle(game, { success: false, narrative: 'You turn to run. You do not get far.', consequences: {}, events: [] }) };
    }
    return { done: false, taken };
  }

  const canDrive = (enc) => POLICE.includes(enc.type) || enc.type === 'shark_goons' || enc.roadside;

  /** Result of the playable getaway: each collision costs a little health. */
  function finishChase(game, enc, escaped, hits) {
    let taken = 0;
    if (hits) taken = Combat.hurt(game, hits * randInt(3, 6));
    if (game.character.health <= 0) game.character.health = 5;
    const r = actOnEncounter(game, enc, 'run', escaped);
    if (taken) r.consequences.healthChange = (r.consequences.healthChange || 0) - taken;
    return r;
  }

  // ---- Paid scouts --------------------------------------------------------

  const clock = (game) => game.world.day * 3 + game.world.period;
  const SCOUT_STALE = 6; // periods, so two days

  /** Someone who knows the city charges more as your name grows. Street smarts haggles it down. */
  const scoutCost = (game) => Math.round((300 + 150 * Math.min(28, game.character.level)) * (1 - Math.min(0.3, game.character.stats.streetSmarts * 0.02)) / 10) * 10;

  /** The last paid report on a city, with its age in parts of a day. */
  function scoutReport(game, city) {
    const r = game.scouts && game.scouts[city]; if (!r) return null;
    const age = clock(game) - r.at; return { ...r, age, stale: age >= SCOUT_STALE };
  }

  /** Pay for a full look at another city before driving there. Takes no move. */
  function scoutCity(game, city) {
    if (!World.getCityByName(city)) return fail('Unknown city.');
    if (city === game.world.currentCity) return fail("You're already here. Take a look around instead.");
    const old = scoutReport(game, city); if (old && old.age === 0) return fail(`Your scout has nothing newer on ${city} yet.`);
    const cost = scoutCost(game); if (game.resources.cash < cost) return fail(`A scout in ${city} wants ${money(cost)} up front.`);
    game.resources.cash -= cost; const m = Economy.ensureMarket(game, city), prices = {}, state = {};
    Economy.DRUG_NAMES.forEach((d) => {
      prices[d] = Math.round(Economy.quoteMid(game, d, city)); const s = Economy.getMarketState(game, d, city); state[d] = { level: s.level, next: s.next, mood: s.mood };
    });
    const ev = game.marketEvent && game.marketEvent.city === city ? game.marketEvent.title : null;
    game.scouts ||= {}; game.scouts[city] = { at: clock(game), day: game.world.day, period: game.world.period, prices, state, heat: Math.round(game.heat.cities[city] || 0), event: ev,
      news: (m.news || []).map((n) => ({ text: n.text, up: n.s < 1 || n.q > 1 })),
      plugs: (Economy.SUPPLIERS[city] || []).map((p) => ({ id: p.id, name: p.name, drugs: p.drugs, busted: ((game.supplierState && game.supplierState[p.id]) || {}).bustedUntilDay > game.world.day })) };
    game.intel[city] = { day: game.world.day, prices: { ...prices } };
    return settle(game, { success: true, message: `Your scout is back from ${city}. That cost ${money(cost)}.` });
  }

  // ---- Moving around ----------------------------------------------------

  function travel(game, cityName) {
    if (cityName === game.world.currentCity) return fail("You're already here.");
    if (game.travelBlocked > 0) return fail('Every road out is closed until the storm passes.');
    const r = World.travelToCity(game, cityName);
    if (!r.success) return fail(r.msg);
    let events = [];
    if (r.firstVisit) events.push(...award(game, { xp: 40, rep: 4 }), { type: 'notice', text: `First time in ${cityName}. +40 XP` });
    // A driver makes the first run of the day for free.
    if (crewHas(game, 'driver') && game.freeRide !== game.world.day) {
      game.freeRide = game.world.day;
      Economy.generatePrices(game);
      const enc = rollEncounter(game, true);
      if (enc) events.push({ type: 'encounter', encounter: markRoadside(enc) });
      events.push({ type: 'notice', text: 'Your driver made good time. The clock never moved.' });
      return settle(game, { success: true, message: r.msg, events });
    }
    const t = endPeriod(game, { travelling: true });
    t.events.forEach((e) => { if (e.type === 'encounter') markRoadside(e.encounter); });
    return { success: true, message: r.msg, events: [...events, ...t.events] };
  }

  const markRoadside = (enc) => { enc.roadside = true; return enc; };

  function visit(game, locationId) {
    if (locationId === game.world.currentLocation) return fail("You're already there.");
    const loc = World.getLocationById(locationId), lock = loc && World.getLocationLock(game, loc);
    if (!loc) return fail('Unknown location.');
    if (lock) return fail(lock.text);
    if (!useMove(game)) return fail(NO_MOVES);
    World.visitLocation(game, locationId);
    Economy.generatePrices(game);
    const events = [];
    if (game.world.day > 1 && chance(0.05 + loc.riskLevel * 0.055)) {
      const enc = Combat.generateEncounter(game, 'location');
      if (enc) events.push({ type: 'encounter', encounter: enc });
    }
    return settle(game, { success: true, message: `You're at ${loc.name}.`, events });
  }

  function here(game) { return World.getLocationById(game.world.currentLocation); }

  function scout(game) {
    if (!useMove(game)) return fail(NO_MOVES);
    const events = award(game, { xp: 12 });
    const hidden = World.getCityLocations(game.world.currentCity).filter((l) => !World.isDiscovered(game, l));
    const smarts = game.character.stats.streetSmarts;
    if (hidden.length && chance(0.3 + smarts * 0.035)) {
      const r = World.discoverLocation(game, hidden[0].id);
      return settle(game, { success: true, message: r.msg, events });
    }
    if (chance(0.55)) return settle(game, { success: true, message: sendIntel(game, true), events });
    const found = randInt(60, 260) * (1 + Math.floor(game.character.level / 3));
    game.resources.cash += found;
    return settle(game, { success: true, message: `Slow afternoon. You picked up ${money(found)} running an errand.`, events });
  }

  function layLow(game) {
    const loc = here(game);
    if (!loc || loc.type !== 'safehouse') return fail('You need to be at the safe house.');
    if (!useMove(game)) return fail(NO_MOVES);
    const owned = !!game.safeHouses[game.world.currentCity], heat = owned ? 12 : 7, hp = owned ? 18 : 10;
    Core.adjustHeat(game, game.world.currentCity, -heat);
    game.character.health = Math.min(game.character.maxHealth, game.character.health + hp);
    return settle(game, { success: true, message: `Curtains drawn, phone off. Heat -${heat}, health +${hp}.` });
  }

  const clinicCost = (game) => Math.round((game.character.maxHealth - game.character.health) * (25 + game.character.level * 5));

  function clinic(game) {
    const cost = clinicCost(game);
    if (cost <= 0) return fail("You're in good shape.");
    if (game.resources.cash < cost) return fail(`The clinic wants ${money(cost)} up front.`);
    if (!useMove(game)) return fail(NO_MOVES);
    game.resources.cash -= cost;
    game.character.health = game.character.maxHealth;
    return settle(game, { success: true, message: `Patched up for ${money(cost)}. No names, no paperwork.` });
  }

  /** Move on a rival's district, or defend one of yours (raid event). */
  function startBattle(game, districtId, squad, raid) {
    if (!raid) {
      const why = Cartel.attackBlocker(game, districtId);
      if (why) return fail(why);
      if (game.character.health < 15) return fail("You can barely stand. Get patched up first.");
      if (!useMove(game)) return fail(NO_MOVES);
    }
    const battle = Cartel.startBattle(game, { districtId, squad, defend: raid || null });
    Core.saveGame(game);
    return { success: true, battle };
  }

  /** Any fight that isn't over ground: corners, debts, convoys, patrols. */
  function startSkirmish(game, skirmish, squad) {
    const battle = Cartel.startBattle(game, { skirmish, squad });
    Core.saveGame(game);
    return { success: true, battle };
  }
  /** Walking away from one costs what was at stake. */
  function yieldSkirmish(game, sk) {
    const lines = [], l = Ladder.settleSkirmish(game, sk, false);
    if (l) lines.push(l.text);
    if (sk.kind === 'corner') { const cut = Math.round(Math.min(game.resources.cash * 0.2, 4000)); game.resources.cash -= cut; lines.push(`You hand over ${money(cut)}.`); }
    if (sk.kind === 'patrol') { Core.adjustHeat(game, game.world.currentCity, 6); const d = Object.keys(game.inventory.drugs)[0]; if (d) { const n = Math.ceil(Economy.getQty(game, d) / 2); Economy.removeDrugs(game, d, n); lines.push(`You ditch ${n} ${d} and walk.`); } else lines.push('Nothing on you. They let you go.'); }
    return settle(game, { success: true, message: lines.join(' ') });
  }

  /** An encounter settled with your people instead of alone. */
  function encounterSkirmish(enc) {
    const police = POLICE.includes(enc.type), s = enc.enemy.strength;
    return { type: 'skirmish', kind: 'encounter', foe: police ? 'police' : null, name: enc.title || enc.enemy.name, power: Math.max(1, Math.round(s * (police ? 0.75 : 0.7))), count: police ? undefined : s <= 3 ? 1 : s <= 6 ? 2 : 3, enc };
  }

  function endBattle(game, retreat) {
    const r = Cartel.finishBattle(game, retreat);
    if (!r) return fail('The fight is over.');
    if (r.won) game.stats.battlesWon = (game.stats.battlesWon || 0) + 1;
    const enc = r.kind === 'encounter' && r.skirmish.enc;
    if (enc) { // hand the result back to the encounter so its own stakes apply
      const o = actOnEncounter(game, enc, retreat ? 'run' : 'fight', retreat ? false : r.won);
      r.narrative = o.narrative; r.consequences = o.consequences; r.events = [...award(game, { xp: r.xp, rep: r.rep }), ...o.events];
      return Object.assign(r, { success: true, message: '' });
    }
    r.events = award(game, { xp: r.xp, rep: r.rep });
    return settle(game, Object.assign(r, { success: true, message: '' }));
  }

  function leaveRaid(game, raid) {
    const [text, good] = Cartel.resolveRaid(game, raid.districtId, raid.foe, raid.power);
    return settle(game, { success: good, message: text });
  }

  // ---- Trading ----------------------------------------------------------

  /** Hand to hand. Uses a move, pays best, draws attention. */
  function workCorner(game, drug) {
    if (!Economy.getQty(game, drug)) return fail(`You aren't carrying ${drug}.`);
    if (!useMove(game)) return fail(NO_MOVES);
    const r = Ladder.workCorner(game, drug);
    r.events = [...award(game, { xp: 10 + Math.round(Math.sqrt(Math.max(0, r.profit)) / 3), rep: 2 }), ...r.events];
    return settle(game, r);
  }
  function sendConvoy(game, id, from) {
    const r = Ladder.sendConvoy(game, id, from);
    if (!r.success) return r;
    r.events = r.skirmish ? [r.skirmish] : award(game, { xp: 60, rep: 15 });
    return settle(game, r);
  }
  function collectDebt(game, id) {
    const r = Ladder.collectDebt(game, id);
    if (!r.success) return r;
    if (!useMove(game)) return fail(NO_MOVES);
    r.events = [r.skirmish];
    return settle(game, r);
  }

  function buy(game, drug, qty) { return settle(game, Economy.buyDrug(game, drug, qty)); }

  function sell(game, drug, qty) {
    const r = Economy.sellDrug(game, drug, qty);
    if (!r.success) return r;
    game.cartel.trade.street += r.revenue;
    r.events = afterSale(game, r, drug);
    return settle(game, r);
  }

  function afterSale(game, r, drug) {
    const loc = here(game), risk = loc ? loc.riskLevel / 3 : 0.8;
    if (!game.crew.some((c) => c.id === 'ghost' && c.alive)) {
      Core.adjustHeat(game, game.world.currentCity, Math.min(7, r.revenue / 14000 + (Economy.DRUGS[drug].category === 'hard' ? 0.8 : 0.3)) * risk);
    }
    // Only real profit builds a name. Weak product costs you one.
    const size = Math.sqrt(Math.max(0, r.profit));
    const rep = (r.quality ?? 100) < 50 ? -Math.ceil(size / 12) : Math.round(size / 9);
    r.xp = clamp(Math.round(size / 2.2), 2, 90);
    r.rep = rep;
    return award(game, { xp: r.xp, rep });
  }

  function deliver(game, orderId) {
    const r = Economy.deliverOrder(game, orderId);
    if (!r.success) return r;
    r.events = [...afterSale(game, r, r.order.drug), ...award(game, { xp: 35, rep: r.order.vip ? 15 : 8 })];
    return settle(game, r);
  }

  function atLab(game) { const l = here(game); return !!l && (l.type === 'trap' || l.type === 'safehouse'); }
  function atPlug(game) { const l = here(game); return !!l && (l.type === 'trap' || l.type === 'docks'); }

  function buyFromPlug(game, id, drug, qty) {
    if (!atPlug(game)) return fail('Plugs only meet at the trap or the docks.');
    return settle(game, Economy.buyFromSupplier(game, id, drug, qty));
  }
  function cut(game, drug, qty) { return atLab(game) ? settle(game, Economy.cutProduct(game, drug, qty)) : fail('You need a trap or a safe house to work in.'); }
  function cook(game, product, qty) {
    if (!atLab(game)) return fail('You need a trap or a safe house to work in.');
    const r = Economy.cookProduct(game, product, qty);
    if (r.success) r.events = award(game, { xp: qty });
    return settle(game, r);
  }

  // ---- Crew and contacts ------------------------------------------------

  const crewSlots = (game) => clamp(1 + Progression.REPUTATION_TIERS.findIndex((t) => t.id === Progression.getReputationTier(game).id), 1, 5);

  function recruit(game, id) {
    if (game.crew.length >= crewSlots(game)) return fail(`You can run ${crewSlots(game)} ${crewSlots(game) === 1 ? 'person' : 'people'} at this rank. Build your rep.`);
    const r = NPCs.recruitCrew(game, id);
    if (r.success) r.events = award(game, { xp: 30 });
    return settle(game, r);
  }
  function fire(game, id) { return settle(game, NPCs.fireCrew(game, id)); }

  const hasMet = (game, id) => !!(game.npcState && game.npcState.met && game.npcState.met[id]);

  function meetContact(game, id) {
    const c = NPCs.getContact(id);
    if (!c || c.city !== game.world.currentCity) return fail('They are not in this city.');
    if (!useMove(game)) return fail(NO_MOVES);
    NPCs.ensureNPCState(game);
    game.npcState.met ||= {};
    const first = !game.npcState.met[id];
    game.npcState.met[id] = true;
    Phone.addContact(game, c.fullName, c.role, '');
    game.stats.peopleMet += first ? 1 : 0;
    game.stats.allContactsMet = Object.keys(NPCs.CONTACTS).every((k) => game.npcState.met[k]);
    const events = first ? award(game, { xp: 50, rep: 5 }) : [];
    const lines = [];
    if (id === 'doc') {
      game.character.health = Math.min(game.character.maxHealth, game.character.health + 30);
      lines.push('Doc looks you over without being asked. +30 health.');
    }
    if (id === 'luna') { for (let i = 0; i < 3; i++) lines.push(sendIntel(game, true)); }
    NPCs.adjustRelationship(game, id, first ? 10 : 3);
    const hidden = World.getCityLocations(c.city).find((l) => !World.isDiscovered(game, l));
    if (first && hidden) lines.push(World.discoverLocation(game, hidden.id).msg);
    const dialogue = NPCs.getAvailableDialogues(game, id).find((d) => d.available);
    return settle(game, { success: true, message: lines.join(' '), contact: c, dialogueId: dialogue && dialogue.dialogueId, events });
  }

  // ---- Jobs -------------------------------------------------------------

  const APPROACHES = {
    charisma:     { label: 'Talk your way in', cue: /meet|convinc|talk|negotiat|deal|recruit|buyer|client|happy|entertain/i },
    stealth:      { label: 'Keep out of sight', cue: /sneak|watch|scout|customs|smuggl|deliver|caught|guard|route|time the/i },
    intimidation: { label: 'Lean on them', cue: /defend|crew|rival|war|leave|clear|confront|protect|ambush|take the/i },
    streetSmarts: { label: 'Outthink it', cue: /find|identify|intel|learn|set up|plan|prepare|gather|locate|hack|test/i }
  };

  function questNeedsChoice(q) {
    const t = Story.QUESTS[q.id];
    if (!t || !t.choices || q.choice !== undefined) return false;
    const at = q.steps.findIndex((s) => /choos|decid|decision|side/i.test(s.description + s.objective));
    return q.currentStep === (at < 0 ? q.steps.length - 1 : at);
  }

  function questApproaches(game, q) {
    const s = q.steps[q.currentStep], text = s.description + ' ' + s.objective, lvl = q.requirements.level || 1;
    return Object.entries(APPROACHES).map(([stat, a]) => {
      const fit = a.cue.test(text) ? 14 : -4;
      const help = (stat === 'stealth' && crewHas(game, 'lookout')) || (stat === 'intimidation' && crewHas(game, 'muscle')) ? 10 : 0;
      return { stat, label: a.label, fits: fit > 0, chance: Math.round(clamp(38 + game.character.stats[stat] * 5 - lvl * 3.5 + game.character.level * 1.5 + fit + help, 8, 95)) };
    });
  }

  function startQuest(game, id) {
    if (Story.getActiveQuests(game).length >= 4) return fail('Finish something first. Four jobs is plenty.');
    const q = Story.startQuest(game, id);
    if (!q) return fail('That job is gone.');
    return settle(game, { success: true, message: `Took the job: ${q.title}.` });
  }

  function workQuest(game, id, stat) {
    const q = Story.getActiveQuests(game).find((x) => x.id === id);
    if (!q) return fail('That job is gone.');
    if (q.cityName !== game.world.currentCity) return fail(`This job is in ${q.cityName}.`);
    if (!useMove(game)) return fail(NO_MOVES);
    const a = questApproaches(game, q).find((x) => x.stat === stat);
    if (Math.random() * 100 < a.chance) return advanceQuest(game, q);
    const hurt = Combat.hurt(game, randInt(6, 15));
    Core.adjustHeat(game, game.world.currentCity, 5);
    if (game.character.health <= 0) game.character.health = 1;
    return settle(game, { success: false, attempted: true, message: `It went sideways. ${hurt} damage, heat +5. The job is still open.`, events: award(game, { xp: 8 }) });
  }

  function chooseQuest(game, id, index) {
    const q = Story.getActiveQuests(game).find((x) => x.id === id), t = Story.QUESTS[id];
    if (!q || !questNeedsChoice(q) || !t.choices[index]) return fail('Nothing to decide.');
    if (q.cityName !== game.world.currentCity) return fail(`This job is in ${q.cityName}.`);
    q.choice = index;
    t.choices[index].effect(game);
    return advanceQuest(game, q);
  }

  function advanceQuest(game, q) {
    const lvl = game.character.level, xp = q.rewards.xp || 0;
    Story.advanceQuestStep(game, q.id); // pays out through Story when the last step lands
    const events = [];
    if (!q.completed) { events.push(...award(game, { xp: 25 })); return settle(game, { success: true, message: 'Clean work. On to the next step.', events }); }
    game.stats.questsCompleted = (game.stats.questsCompleted || 0) + 1;
    if (game.character.level > lvl) {
      game.progression.skillPoints += game.character.level - lvl;
      events.push({ type: 'levelup', level: game.character.level });
    }
    events.push(...award(game, { rep: 25 + (q.requirements.level || 1) * 10 }));
    return settle(game, { success: true, completed: true, quest: q, message: `${q.title} is done. ${money(q.rewards.cash || 0)} and ${xp} XP.`, events });
  }

  // ---- Property, gear, growth ------------------------------------------

  const wrap = (fn) => (game, ...args) => {
    const r = fn(game, ...args) || fail('Nothing happened.');
    r.message ||= r.msg;
    return settle(game, r);
  };

  function equip(game, id) {
    if (!game.inventory.weapons.some((w) => w.id === id)) return fail("You don't own that.");
    game.inventory.weapons.forEach((w) => { w.equipped = w.id === id; });
    return settle(game, { success: true, message: 'Equipped.' });
  }

  // ---- Endings ----------------------------------------------------------

  function finish(game, reason) {
    game.gameOver = true;
    game.gameComplete = reason === 'retired';
    const score = Story.calculateFinalScore(game);
    let { title, narrative } = score.ending, total = score.score;
    if (reason === 'dead') {
      title = 'Six Feet Under';
      narrative = Story.getEndingNarrative('six_feet_under');
      total = Math.floor(Object.values(score.breakdown).reduce((a, b) => a + b, 0) * 0.5);
    } else if (score.ending.id === 'behind_bars' && game.heat.federal <= 75) {
      title = 'Walked Away';
      narrative = ['You settled up, packed one bag and left the phone in a storm drain.', 'No headline, no funeral, no trial. Most people in this business never get to write that ending.'];
      total = Math.round(total * 2.4);
    }
    if (reason === 'retired' && !Object.keys(Cartel.CARTELS).some((id) => Cartel.alive(game, id))) {
      title = 'The Last Cartel';
      narrative = ['Five organisations ran this country when you started. You buried every one of them.', `Now the maps are drawn in a back room under one name: ${game.cartel.name}.`];
      total = Math.round(total * 1.5);
    }
    const entry = { name: game.character.name, score: total, title, netWorth: Core.calculateNetWorth(game), day: game.world.day, date: Date.now() };
    const scores = [...Core.loadHighScores(), entry].sort((a, b) => b.score - a.score).slice(0, 10);
    Core.saveHighScores(scores);
    checkMilestones(game);
    Core.saveGame(game);
    return { type: 'gameover', reason, title, narrative, score: total, breakdown: score.breakdown, rank: scores.indexOf(entry) + 1, entry };
  }

  function retire(game) {
    if (game.resources.debt > 0) return fail('Not while you owe Viktor.');
    return { success: true, message: '', events: [finish(game, 'retired')] };
  }

  window.Engine = {
    newGame, newGamePlus, loadGame, refresh, endPeriod, maxMoves,
    getWeather, policeRisk, here, money,
    travel, visit, scout, scoutCity, scoutCost, scoutReport, layLow, clinic, clinicCost,
    startBattle, battleAct: (game, ...a) => { const r = Cartel.act(game, ...a); if (r.success) Core.saveGame(game); return r; }, endBattle, leaveRaid, startSkirmish, yieldSkirmish, encounterSkirmish,
    workCorner, sendConvoy, collectDebt, front: wrap(Ladder.front), forgive: wrap(Ladder.forgive), buyLot: wrap(Ladder.buyLot), upgradeArms: wrap(Ladder.upgradeArms),
    hire: wrap(Cartel.hire), dismiss: wrap(Cartel.dismiss), assign: wrap(Cartel.assign), setRoute: wrap(Cartel.setRoute),
    buildSite: wrap(Cartel.buildSite), setProduct: wrap(Cartel.setProduct), upgradeSite: wrap(Cartel.upgradeSite), store: wrap(Cartel.store), collect: wrap(Cartel.collect),
    buy, sell, deliver, buyFromPlug, cut, cook, atLab, atPlug,
    recruit, fire, crewSlots, meetContact, hasMet,
    questApproaches, questNeedsChoice, startQuest, workQuest, chooseQuest,
    chooseBeat, chooseDilemma,
    actOnEncounter, startFight, fightRound, fightOdds, fleeFight, canDrive, finishChase, FIGHT_MOVES: MOVES,
    equip, retire,
    buyWeapon: wrap(Combat.buyWeapon), buyGear: wrap(Combat.buyGear),
    buyUpgrade: wrap(Progression.buyUpgrade), unlockPerk: wrap(Progression.unlockPerk),
    allocateStat: (game, stat) => settle(game, { success: Core.allocateStat(game, stat, 1), message: 'No points to spend.' }),
    buySafeHouse: wrap(World.buySafeHouse), buyBusiness: wrap(World.buyBusiness),
    stashCash: wrap(World.stashCash), retrieveCash: wrap(World.retrieveCash),
    stashDrugs: wrap(World.stashDrugs), retrieveDrugs: wrap(World.retrieveDrugs),
    deposit: wrap(Economy.depositBank), withdraw: wrap(Economy.withdrawBank),
    borrow: wrap(Economy.borrowMoney), repay: wrap(Economy.repayDebt)
  };
})();
