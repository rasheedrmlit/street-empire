// ============================================================
// Street Empire - Economy
// Per-city markets with memory: prices drift around a local mean,
// your own trades move them, and every quote has a buy/sell spread.
// ============================================================

(function () {
  'use strict';

  const DRUGS = {
    Edibles:  { code: 'EDB', base: 200,   volatility: 0.35, category: 'soft' },
    Weed:     { code: 'WED', base: 350,   volatility: 0.40, category: 'soft' },
    Adderall: { code: 'ADR', base: 500,   volatility: 0.40, category: 'pharma' },
    Shrooms:  { code: 'SHR', base: 600,   volatility: 0.50, category: 'psychedelic' },
    Xanax:    { code: 'XAN', base: 800,   volatility: 0.45, category: 'pharma' },
    Molly:    { code: 'MOL', base: 1200,  volatility: 0.55, category: 'party' },
    Crack:    { code: 'CRK', base: 1500,  volatility: 0.70, category: 'hard' },
    LSD:      { code: 'LSD', base: 1800,  volatility: 0.50, category: 'psychedelic' },
    Lean:     { code: 'LEN', base: 2000,  volatility: 0.50, category: 'pharma' },
    Meth:     { code: 'MTH', base: 3000,  volatility: 0.60, category: 'hard' },
    Ketamine: { code: 'KET', base: 3500,  volatility: 0.55, category: 'psychedelic' },
    Heroin:   { code: 'HRN', base: 5000,  volatility: 0.65, category: 'hard' },
    Cocaine:  { code: 'COK', base: 15000, volatility: 0.60, category: 'hard' },
    Fentanyl: { code: 'FEN', base: 25000, volatility: 0.80, category: 'hard' },
    // Made, never bought: only listed once you hold some.
    Designer:   { code: 'DSG', base: 7500, volatility: 0.45, category: 'party', crafted: true },
    'Blue Sky': { code: 'BLU', base: 9000, volatility: 0.45, category: 'hard',  crafted: true }
  };
  const DRUG_NAMES = Object.keys(DRUGS);

  // Local cost structure by city economy and product category.
  const CITY_ECONOMY_MODS = {
    'import-heavy':         { hard: 0.7, soft: 1.0, party: 1.2, pharma: 0.9, psychedelic: 1.1 },
    'high-demand':          { hard: 1.3, soft: 1.2, party: 1.4, pharma: 1.1, psychedelic: 1.2 },
    'entertainment-driven': { hard: 1.1, soft: 0.8, party: 1.5, pharma: 1.0, psychedelic: 1.3 },
    'distribution-hub':     { hard: 1.0, soft: 0.9, party: 0.9, pharma: 1.0, psychedelic: 1.0 },
    'supply-rich':          { hard: 0.6, soft: 0.7, party: 0.8, pharma: 0.8, psychedelic: 0.9 },
    'survival-market':      { hard: 1.2, soft: 0.6, party: 0.7, pharma: 1.3, psychedelic: 0.8 },
    'distribution-south':   { hard: 0.9, soft: 0.8, party: 1.3, pharma: 1.0, psychedelic: 1.1 },
    'opioid-heavy':         { hard: 1.4, soft: 1.0, party: 0.9, pharma: 0.6, psychedelic: 1.0 },
    'recreational-boom':    { hard: 1.3, soft: 1.1, party: 1.5, pharma: 1.2, psychedelic: 0.7 },
    'tech-money':           { hard: 1.2, soft: 1.0, party: 1.1, pharma: 1.3, psychedelic: 0.6 },
    'mountain-gateway':     { hard: 1.1, soft: 0.5, party: 1.0, pharma: 0.9, psychedelic: 0.8 },
    'border-corridor':      { hard: 0.65, soft: 0.9, party: 0.9, pharma: 0.8, psychedelic: 1.2 }
  };

  // discount is the supplier's opening edge; trust widens it.
  function plug(id, name, personality, reliability, drugs, discount, canGetBusted) {
    return { id, name, personality, reliability, drugs, discount, canGetBusted };
  }
  const SUPPLIERS = {
    'Los Angeles': [
      plug('ls_plug_1', 'Big Marco', 'Loud and flashy, always wearing gold chains.', 0.85, ['Weed', 'Edibles', 'Lean', 'Cocaine'], 0.75, true),
      plug('ls_plug_2', 'Silent Vee', 'Barely speaks. Texts only. Never late.', 0.95, ['Meth', 'Heroin', 'Crack'], 0.8, true),
      plug('ls_plug_3', 'Dr. Feel', 'Ex-pharmacist. Clean operation, premium product.', 0.9, ['Xanax', 'Adderall', 'Molly', 'Ketamine'], 0.7, false)
    ],
    'Miami': [
      plug('vc_plug_1', 'Cuban Pete', 'Old school. Deals in bulk. Trusts no one new.', 0.8, ['Cocaine', 'Crack', 'Weed', 'Lean'], 0.65, true),
      plug('vc_plug_2', 'Neon Nikki', 'Club queen. Knows everyone in the nightlife scene.', 0.75, ['Molly', 'LSD', 'Ketamine', 'Shrooms'], 0.8, true)
    ],
    'New York': [
      plug('lc_plug_1', 'Ray Stacks', 'Runs the projects. Dangerous but consistent.', 0.7, ['Crack', 'Heroin', 'Fentanyl', 'Meth'], 0.6, true),
      plug('lc_plug_2', 'Smooth Eddie', 'Wears suits. Treats it like a business.', 0.9, ['Cocaine', 'Lean', 'Weed', 'Edibles'], 0.75, true)
    ],
    'Seattle': [
      plug('sf_plug_1', 'Tech Bao', 'Startup money. Encrypted everything.', 0.9, ['Adderall', 'Molly', 'LSD', 'Ketamine'], 0.7, false),
      plug('sf_plug_3', 'Fog', 'No one has seen his face. Dead drops only.', 0.6, ['Fentanyl', 'Heroin', 'Crack', 'Xanax'], 0.6, true)
    ],
    'Las Vegas': [
      plug('lv_plug_1', 'Casino Carl', 'High roller. Only deals at the tables.', 0.75, ['Cocaine', 'Molly', 'Lean', 'Xanax'], 0.7, true),
      plug('lv_plug_3', 'Pixie', 'Rave organizer. Glitter and good vibes.', 0.7, ['LSD', 'Shrooms', 'Ketamine', 'Edibles', 'Weed'], 0.8, false)
    ],
    'Chicago': [
      plug('ch_plug_1', 'Deacon Wells', 'Runs the freight yards. Quotes scripture and tonnage.', 0.88, ['Heroin', 'Cocaine', 'Weed', 'Adderall'], 0.72, true)
    ],
    'Houston': [
      plug('ho_plug_1', 'Tía Rosa', 'Runs a taqueria as a front. Three generations deep.', 0.85, ['Weed', 'Edibles', 'Cocaine', 'Meth'], 0.68, true),
      plug('ho_plug_2', 'The Pharmacist', 'Meticulous. Lab coat. Pharmaceutical grade only.', 0.95, ['Xanax', 'Adderall', 'Lean', 'Heroin'], 0.7, false)
    ],
    'Detroit': [
      plug('de_plug_1', 'Assembly Al', 'Laid off the line in 08. Still keeps shift hours.', 0.82, ['Weed', 'Crack', 'Molly', 'Shrooms'], 0.7, true)
    ],
    'Atlanta': [
      plug('at_plug_1', 'Trippy Tina', 'Lives in a van. Festival circuit supplier.', 0.65, ['LSD', 'Shrooms', 'Molly', 'Ketamine'], 0.7, false),
      plug('at_plug_2', 'Double-Cup Dre', 'Studio by day. Knows every pharmacy tech in Fulton.', 0.85, ['Lean', 'Weed', 'Xanax'], 0.72, true)
    ],
    'Philadelphia': [
      plug('ph_plug_1', 'Sister Mercy', 'Night nurse. Has never once raised her voice.', 0.92, ['Xanax', 'Adderall', 'Heroin', 'Ketamine'], 0.68, true)
    ],
    'Denver': [
      plug('dn_plug_1', 'Ranger Rick', 'Licensed grower. The books cover about half of it.', 0.93, ['Weed', 'Edibles', 'Shrooms', 'LSD'], 0.62, false)
    ],
    'Phoenix': [
      plug('px_plug_1', 'Desert Fox', 'Lives off-grid. Meets you at mile markers.', 0.8, ['Meth', 'Crack', 'Fentanyl', 'Heroin'], 0.62, true)
    ]
  };

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const rand = (lo, hi) => Math.random() * (hi - lo) + lo;
  const randInt = (lo, hi) => Math.floor(rand(lo, hi + 1));
  const money = (n) => '$' + Math.round(n).toLocaleString();
  const fail = (message) => ({ success: false, message });
  const hasPerk = (game, id) => !!(window.Progression && window.Progression.hasPerk(game, id));

  // ---- Inventory --------------------------------------------------------

  const getQty = (game, drug) => game.inventory.drugs[drug] || 0;
  const getQuality = (game, drug) => (game.inventory.quality && game.inventory.quality[drug]) ?? 100;
  const getAvgCost = (game, drug) => (game.inventory.cost && game.inventory.cost[drug]) || 0;

  /** Add units, blending purity and average cost with what is already held. */
  function addDrugs(game, drug, qty, unitCost = 0, quality = 100) {
    const inv = game.inventory;
    inv.quality ||= {}; inv.cost ||= {};
    const had = inv.drugs[drug] || 0, total = had + qty;
    if (total <= 0) return;
    inv.quality[drug] = ((inv.quality[drug] ?? 100) * had + quality * qty) / total;
    inv.cost[drug] = ((inv.cost[drug] || 0) * had + unitCost * qty) / total;
    inv.drugs[drug] = total;
  }

  function removeDrugs(game, drug, qty) {
    const inv = game.inventory, left = (inv.drugs[drug] || 0) - qty;
    if (left > 0) inv.drugs[drug] = left;
    else {
      delete inv.drugs[drug];
      if (inv.quality) delete inv.quality[drug];
      if (inv.cost) delete inv.cost[drug];
    }
  }

  const getInventoryCount = (game) => window.Core.getInventoryCount(game);
  const freeSpace = (game) => Math.max(0, game.inventoryLimit - getInventoryCount(game));

  // ---- Pricing ----------------------------------------------------------

  /** Fraction one traded unit moves the price; big-ticket product is thinner. */
  function unitImpact(game, drug, city) {
    const customers = (game.customerBase && game.customerBase[city]) || 0;
    const base = 4.2e-5 * Math.pow(DRUGS[drug].base, 0.75);
    return base / (1 + customers / 80);
  }

  function ensureMarket(game, city) {
    game.market ||= {};
    if (!game.market[city]) {
      const m = { drift: {}, pressure: {}, history: {} };
      DRUG_NAMES.forEach((d) => {
        m.drift[d] = 1 + rand(-0.4, 0.4) * DRUGS[d].volatility;
        m.pressure[d] = 0;
        m.history[d] = [];
      });
      game.market[city] = m;
      // Seed a short believable history so charts are never empty.
      for (let i = 0; i < 9; i++) { stepDrift(m); DRUG_NAMES.forEach((d) => m.history[d].push(Math.round(quoteMid(game, d, city, true)))); }
    }
    return game.market[city];
  }

  /** Mean-reverting walk: yesterday's price matters, extremes fade. */
  function stepDrift(m) {
    DRUG_NAMES.forEach((d) => {
      const v = DRUGS[d].volatility;
      let x = m.drift[d];
      x += 0.18 * (1 - x) + rand(-1, 1) * v * 0.22;
      if (Math.random() < 0.025) x *= Math.random() < 0.5 ? 0.65 : 1.45; // local shock
      m.drift[d] = clamp(x, 1 - v * 0.85, 1 + v * 1.15);
    });
  }

  function locationFactor(game, category) {
    const mod = game.locationPriceModifier || 1;
    if (mod <= 1) return mod;
    // Clubs and strips pay up for party product, much less for the rest.
    return category === 'party' || category === 'psychedelic' ? mod : 1 + (mod - 1) * 0.45;
  }

  /** Mid price before the spread. `plain` ignores where you stand (used for history). */
  function quoteMid(game, drug, city, plain) {
    const d = DRUGS[drug], m = game.market[city];
    const cityObj = window.World.getCityByName(city);
    const eco = Math.pow((CITY_ECONOMY_MODS[cityObj && cityObj.economy] || {})[d.category] || 1, 0.75);
    const heat = 1 + (game.heat.cities[city] || 0) * 0.003;
    const growth = 1 + (game.world.day - 1) * 0.006;
    const p = game.world.period;
    let time = 1;
    if (p === 2 && (d.category === 'party' || d.category === 'psychedelic')) time = 1.15;
    if (p === 0 && d.category === 'soft') time = 0.93;
    const here = !plain && city === game.world.currentCity;
    const ev = game.marketEvent;
    const event = ev && ev.city === city ? ev.multiplier : 1;
    const rivals = !plain && window.NPCs ? 0.5 + window.NPCs.getRivalPriceEffect(game, city) / 2 : 1;
    const pressure = Math.exp(-unitImpact(game, drug, city) * m.pressure[drug]);
    return Math.max(1, d.base * eco * m.drift[drug] * heat * growth * time * event * rivals * pressure *
      (here ? locationFactor(game, d.category) : 1));
  }

  /** Half-spread: what the street takes on each side. Charisma narrows it. */
  const spread = (game) => clamp(0.105 - game.character.stats.charisma * 0.0045, 0.015, 0.1);

  function qualityFactor(q) { return 0.25 + 0.75 * (q / 100); }

  function supplierEventFactor(game) {
    const ev = game.buyDeal;
    return ev && ev.city === game.world.currentCity ? ev.multiplier : 1;
  }

  /** Cost of buying qty now, including the price climbing as you clear the block. */
  function quoteBuy(game, drug, qty) {
    const city = game.world.currentCity, k = unitImpact(game, drug, city);
    const start = quoteMid(game, drug, city) * (1 + spread(game)) * supplierEventFactor(game);
    const total = k * qty < 1e-9 ? start * qty : start * (Math.exp(k * qty) - 1) / k;
    return { unit: Math.round(start), total: Math.round(total), avg: qty ? total / qty : start };
  }

  function quoteSell(game, drug, qty) {
    const city = game.world.currentCity, k = unitImpact(game, drug, city);
    const start = quoteMid(game, drug, city) * (1 - spread(game)) * qualityFactor(getQuality(game, drug)) * sellBonus(game, drug);
    const total = k * qty < 1e-9 ? start * qty : start * (1 - Math.exp(-k * qty)) / k;
    return { unit: Math.round(start), total: Math.round(total), avg: qty ? total / qty : start };
  }

  function sellBonus(game, drug) {
    let b = 1;
    const has = (id) => game.crew.some((c) => c.id === id && c.alive);
    if (has('duchess') && (drug === 'Cocaine' || drug === 'Molly')) b *= 1.25;
    if (has('professor') && DRUGS[drug].crafted) b *= 1.2;
    return b * (game.prestige ? 1 + game.prestige * 0.05 : 1);
  }

  function maxAffordable(game, drug) {
    let lo = 0, hi = freeSpace(game);
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (quoteBuy(game, drug, mid).total <= game.resources.cash) lo = mid; else hi = mid - 1;
    }
    return lo;
  }

  /** Refresh posted prices for the current city and remember what you saw. */
  function generatePrices(game) {
    const city = game.world.currentCity, m = ensureMarket(game, city);
    game.prices = {}; game.priceHistory = {};
    DRUG_NAMES.forEach((d) => {
      game.prices[d] = Math.round(quoteMid(game, d, city));
      game.priceHistory[d] = m.history[d];
    });
    game.intel ||= {};
    const seen = {};
    DRUG_NAMES.forEach((d) => { seen[d] = Math.round(quoteMid(game, d, city, true)); });
    game.intel[city] = { day: game.world.day, prices: seen };
    return game.prices;
  }

  /** One period passes in every market the player has touched. */
  function tickMarkets(game) {
    if (game.marketEvent && --game.marketEvent.periods <= 0) game.marketEvent = null;
    if (game.buyDeal && --game.buyDeal.periods <= 0) game.buyDeal = null;
    Object.keys(game.market || {}).forEach((city) => {
      const m = game.market[city];
      stepDrift(m);
      DRUG_NAMES.forEach((d) => {
        m.pressure[d] *= 0.8;
        m.history[d].push(Math.round(quoteMid(game, d, city, true)));
        if (m.history[d].length > 24) m.history[d].shift();
      });
    });
    generatePrices(game);
  }

  function getPriceTrend(game, drug) {
    const h = (game.priceHistory && game.priceHistory[drug]) || [];
    if (h.length < 2) return 0;
    return (h[h.length - 1] - h[h.length - 2]) / h[h.length - 2];
  }

  // ---- Street trades ----------------------------------------------------

  function buyDrug(game, drug, qty) {
    if (!DRUGS[drug] || DRUGS[drug].crafted) return fail('Nobody sells that on the street.');
    qty = Math.floor(qty);
    if (!(qty > 0)) return fail('Enter a quantity.');
    if (qty > freeSpace(game)) return fail(`No room. ${freeSpace(game)} slots left.`);
    const q = quoteBuy(game, drug, qty);
    if (q.total > game.resources.cash) return fail(`You need ${money(q.total)}.`);
    game.resources.cash -= q.total;
    addDrugs(game, drug, qty, q.total / qty);
    game.market[game.world.currentCity].pressure[drug] -= qty;
    game.stats.totalBought += qty;
    generatePrices(game);
    return { success: true, message: `Bought ${qty} ${drug} for ${money(q.total)}.`, cost: q.total, qty };
  }

  function sellDrug(game, drug, qty) {
    qty = Math.floor(qty);
    if (!(qty > 0)) return fail('Enter a quantity.');
    if (getQty(game, drug) < qty) return fail(`You only have ${getQty(game, drug)} ${drug}.`);
    const q = quoteSell(game, drug, qty);
    const quality = getQuality(game, drug), profit = q.total - getAvgCost(game, drug) * qty;
    game.resources.cash += q.total;
    removeDrugs(game, drug, qty);
    game.market[game.world.currentCity].pressure[drug] += qty;
    recordSale(game, q.total, qty, profit);
    growCustomers(game, qty, quality);
    generatePrices(game);
    return { success: true, message: `Sold ${qty} ${drug} for ${money(q.total)}.`, revenue: q.total, profit: Math.round(profit), quality, qty };
  }

  function recordSale(game, revenue, qty, profit) {
    const s = game.stats;
    s.totalSold += qty;
    s.totalSales = (s.totalSales || 0) + 1;
    s.profitMade += Math.round(profit);
    s.largestSale = Math.max(s.largestSale || 0, revenue);
  }

  /** Steady good product builds a local following, which deepens the market. */
  function growCustomers(game, qty, quality) {
    const city = game.world.currentCity;
    game.customerBase ||= {};
    let gain = Math.min(3, Math.sqrt(qty) * 0.5) * (quality - 45) / 55;
    if (gain > 0 && window.NPCs && game.crew.some((c) => c.role === 'dealer' && c.alive)) gain *= 1.5;
    if (gain > 0 && game.crew.some((c) => c.id === 'preacher' && c.alive)) gain *= 1.33;
    game.customerBase[city] = clamp((game.customerBase[city] || 0) + gain, 0, 200);
  }

  // ---- Plugs ------------------------------------------------------------

  function getAvailableSuppliers(game) {
    game.supplierState ||= {};
    return (SUPPLIERS[game.world.currentCity] || []).map((s) => {
      const st = game.supplierState[s.id] ||= { relationship: 0, bustedUntilDay: 0, spentDay: 0, spent: 0 };
      if (st.spentDay !== game.world.day) { st.spentDay = game.world.day; st.spent = 0; }
      return Object.assign({}, s, st, { busted: st.bustedUntilDay > game.world.day, allowance: supplierAllowance(game, st) });
    });
  }

  /** Dollar value a plug will front you per day; grows with trust and rep. */
  function supplierAllowance(game, st) {
    const cap = 8000 + st.relationship * 900 + Math.min(60000, (game.character.reputation || 0) * 25);
    return Math.max(0, Math.round(cap - st.spent));
  }

  function supplierPrice(game, supplier, drug) {
    const st = game.supplierState[supplier.id];
    const f = 0.99 - (1 - supplier.discount) * 0.25 - (st.relationship / 100) * 0.12;
    return Math.max(1, Math.round(quoteMid(game, drug, game.world.currentCity, true) * f));
  }

  function buyFromSupplier(game, supplierId, drug, qty) {
    const s = getAvailableSuppliers(game).find((x) => x.id === supplierId);
    if (!s) return fail('They are not in this city.');
    if (s.busted) return fail(`${s.name} is lying low until day ${s.bustedUntilDay}.`);
    if (!s.drugs.includes(drug)) return fail(`${s.name} doesn't carry ${drug}.`);
    qty = Math.floor(qty);
    if (!(qty > 0)) return fail('Enter a quantity.');
    const total = supplierPrice(game, s, drug) * qty, st = game.supplierState[supplierId];
    if (qty > freeSpace(game)) return fail(`No room. ${freeSpace(game)} slots left.`);
    if (total > s.allowance) return fail(`${s.name} will only move ${money(s.allowance)} more to you today.`);
    if (total > game.resources.cash) return fail(`You need ${money(total)}.`);
    if (Math.random() > s.reliability) {
      st.spent += Math.round(total / 2);
      return fail(`${s.name} came up short. Try again or come back tomorrow.`);
    }
    game.resources.cash -= total;
    addDrugs(game, drug, qty, total / qty);
    st.spent += total;
    st.relationship = Math.min(100, st.relationship + 2 + Math.min(6, total / 8000));
    game.stats.totalBought += qty;
    game.supplierRelations ||= {};
    game.supplierRelations[supplierId] = st.relationship;
    if (s.canGetBusted && Math.random() < 0.04) st.bustedUntilDay = game.world.day + randInt(3, 6);
    return { success: true, message: `${s.name} sold you ${qty} ${drug} for ${money(total)}.`, cost: total, qty };
  }

  // ---- Lab --------------------------------------------------------------

  function labCapacity(game) {
    const cooks = game.crew.filter((c) => c.role === 'cook' && c.alive).length;
    const cap = 25 + cooks * 30 + (hasPerk(game, 'the_cook') ? 20 : 0);
    const used = game.lab && game.lab.day === game.world.day ? game.lab.used : 0;
    return { cap, left: Math.max(0, cap - used) };
  }

  function useLab(game, n) {
    if (!game.lab || game.lab.day !== game.world.day) game.lab = { day: game.world.day, used: 0 };
    game.lab.used += n;
  }

  const canCut = (game, drug) => {
    const d = DRUGS[drug];
    return !!d && !d.crafted && (d.category === 'hard' || d.category === 'pharma' || (d.category === 'soft' && hasPerk(game, 'street_pharmacist')));
  };

  function cutRatio(game) {
    if (hasPerk(game, 'breaking_bad')) return 4;
    return window.NPCs && game.crew.some((c) => c.role === 'cook' && c.alive) ? 3 : 2;
  }

  /** Stretch product. Purity is conserved, so more units means weaker units. */
  function previewCut(game, drug, qty) {
    const ratio = cutRatio(game), have = getQty(game, drug);
    const added = Math.min(qty * (ratio - 1), freeSpace(game));
    const filler = hasPerk(game, 'quality_control') ? 0.5 : 0;
    const q = getQuality(game, drug);
    return { added, ratio, quality: Math.max(5, (q * have + q * filler * added) / Math.max(1, have + added)) };
  }

  function cutProduct(game, drug, qty) {
    qty = Math.floor(qty);
    if (!canCut(game, drug)) return fail(`${drug} can't be stretched.`);
    if (!(qty > 0) || getQty(game, drug) < qty) return fail(`Not enough ${drug}.`);
    if (qty > labCapacity(game).left) return fail(`The lab can only take ${labCapacity(game).left} more units today.`);
    const p = previewCut(game, drug, qty);
    if (p.added <= 0) return fail('No room for the extra weight.');
    const cost = getAvgCost(game, drug) * getQty(game, drug);
    game.inventory.drugs[drug] += p.added;
    game.inventory.quality[drug] = p.quality;
    game.inventory.cost[drug] = cost / game.inventory.drugs[drug];
    useLab(game, qty);
    const karma = drug === 'Fentanyl' ? -15 : DRUGS[drug].category === 'hard' ? -5 : -2;
    window.Core.adjustKarma(game, karma);
    game.stats.timesCut = (game.stats.timesCut || 0) + 1;
    return { success: true, message: `Stretched ${drug}: ${p.added} more units, purity now ${Math.round(p.quality)}%.`, karma };
  }

  const RECIPES = {
    Designer:   { perk: 'the_cook',   inputs: { Molly: 1, Ketamine: 1 } },
    'Blue Sky': { perk: 'heisenberg', inputs: { Meth: 1 } }
  };

  function cookProduct(game, product, qty) {
    const r = RECIPES[product];
    qty = Math.floor(qty);
    if (!r) return fail('Unknown recipe.');
    if (!hasPerk(game, r.perk)) return fail('You need the right Chemist perk for that.');
    if (!(qty > 0)) return fail('Enter a quantity.');
    if (qty > labCapacity(game).left) return fail(`The lab can only take ${labCapacity(game).left} more units today.`);
    for (const [d, n] of Object.entries(r.inputs)) if (getQty(game, d) < n * qty) return fail(`You need ${n * qty} ${d}.`);
    let cost = 0, quality = 100;
    for (const [d, n] of Object.entries(r.inputs)) {
      cost += getAvgCost(game, d) * n; quality = Math.min(quality, getQuality(game, d));
      removeDrugs(game, d, n * qty);
    }
    addDrugs(game, product, qty, cost, quality);
    useLab(game, qty);
    return { success: true, message: `Cooked ${qty} ${product} at ${Math.round(quality)}% purity.` };
  }

  // ---- Buyer orders -----------------------------------------------------

  const BUYERS = ['A studio engineer', 'A campus rep', 'A hotel concierge', 'A tour manager', 'A stage crew', 'A private chef', 'A bachelor party'];

  function maybeCreateOrder(game) {
    game.orders ||= [];
    const day = game.world.day;
    game.orders = game.orders.filter((o) => o.expires >= day);
    const connected = hasPerk(game, 'connected');
    if (game.orders.length >= (connected ? 5 : 3) || Math.random() > (connected ? 0.45 : 0.26)) return null;
    const vips = window.NPCs ? Object.values(window.NPCs.VIP_CUSTOMERS) : [];
    const rep = game.character.reputation || 0;
    const vip = (connected || rep >= 100) && Math.random() < 0.5 ? vips[randInt(0, vips.length - 1)] : null;
    const cities = window.World.CITIES.map((c) => c.name);
    const city = vip ? vip.city : cities[randInt(0, cities.length - 1)];
    // Ask for something the player could plausibly bankroll.
    const worth = Math.max(4000, game.resources.cash + game.resources.bank);
    const pool = (vip ? vip.preferredDrugs : DRUG_NAMES).filter((d) => DRUGS[d] && !DRUGS[d].crafted && DRUGS[d].base * 3 <= worth);
    if (!pool.length) return null;
    const drug = pool[randInt(0, pool.length - 1)];
    const budget = worth * rand(0.25, 0.6);
    const qty = clamp(Math.round(budget / DRUGS[drug].base), 3, Math.max(5, Math.floor(game.inventoryLimit * 0.5)));
    ensureMarket(game, city);
    const unit = Math.round(quoteMid(game, drug, city, true) * rand(1.25, vip ? 1.7 : 1.5) / 5) * 5;
    const order = { id: 'o' + day + '_' + Math.random().toString(36).slice(2, 7), who: vip ? vip.nickname : BUYERS[randInt(0, BUYERS.length - 1)], vip: !!vip, city, drug, qty, unit, expires: day + randInt(3, 6) };
    game.orders.push(order);
    return order;
  }

  function deliverOrder(game, id) {
    const i = (game.orders || []).findIndex((o) => o.id === id);
    if (i < 0) return fail('That order is gone.');
    const o = game.orders[i];
    if (o.city !== game.world.currentCity) return fail(`Deliver this in ${o.city}.`);
    if (getQty(game, o.drug) < o.qty) return fail(`They want ${o.qty} ${o.drug}. You have ${getQty(game, o.drug)}.`);
    if (getQuality(game, o.drug) < 60) return fail('They tested it. Too weak. They want 60% purity or better.');
    const revenue = o.unit * o.qty, profit = revenue - getAvgCost(game, o.drug) * o.qty;
    removeDrugs(game, o.drug, o.qty);
    game.resources.cash += revenue;
    recordSale(game, revenue, o.qty, profit);
    game.orders.splice(i, 1);
    game.stats.ordersFilled = (game.stats.ordersFilled || 0) + 1;
    return { success: true, message: `${o.who} paid ${money(revenue)}.`, revenue, profit, order: o };
  }

  // ---- Money ------------------------------------------------------------

  const MAX_DEBT = 100000;
  const QUIET_DEPOSIT = 10000;

  function borrowMoney(game, amount) {
    amount = Math.floor(amount);
    if (!(amount > 0)) return fail('Enter an amount.');
    const room = MAX_DEBT - game.resources.debt;
    if (amount > room) return fail(room > 0 ? `Viktor will go ${money(room)} more, no further.` : 'Viktor is done lending to you.');
    game.resources.debt += amount;
    game.resources.cash += amount;
    return { success: true, message: `Borrowed ${money(amount)}. You owe ${money(game.resources.debt)}.` };
  }

  function repayDebt(game, amount) {
    if (game.resources.debt <= 0) return fail("You don't owe anything.");
    amount = Math.min(Math.floor(amount), game.resources.debt, game.resources.cash);
    if (!(amount > 0)) return fail('No cash to pay with.');
    game.resources.cash -= amount;
    game.resources.debt -= amount;
    if (game.resources.debt === 0 && game.stats.debtPaidOffDay === undefined) game.stats.debtPaidOffDay = game.world.day;
    return { success: true, message: game.resources.debt ? `Paid ${money(amount)}. ${money(game.resources.debt)} to go.` : 'Paid in full. Viktor has no claim on you.' };
  }

  /** Cash you can bank today before the paperwork draws federal attention. */
  function quietDepositLimit(game) {
    const cap = (game.businesses || []).reduce((s, b) => s + (b.launderPerDay || 0), 0) * (hasPerk(game, 'money_launderer') ? 2 : 1);
    const used = game.deposits && game.deposits.day === game.world.day ? game.deposits.total : 0;
    return { cap: QUIET_DEPOSIT + cap, left: Math.max(0, QUIET_DEPOSIT + cap - used) };
  }

  function depositBank(game, amount) {
    amount = Math.min(Math.floor(amount), game.resources.cash);
    if (!(amount > 0)) return fail('No cash to deposit.');
    const over = Math.max(0, amount - quietDepositLimit(game).left);
    if (!game.deposits || game.deposits.day !== game.world.day) game.deposits = { day: game.world.day, total: 0 };
    game.deposits.total += amount;
    game.resources.cash -= amount;
    game.resources.bank += amount;
    let heat = 0;
    if (over > 0) {
      heat = Math.min(25, Math.max(1, Math.round(over / 12000)));
      window.Core.adjustFederal(game, heat);
    }
    return { success: true, federal: heat, message: `Deposited ${money(amount)}.` + (heat ? ` The bank filed a report: federal heat +${heat}.` : '') };
  }

  function withdrawBank(game, amount) {
    amount = Math.min(Math.floor(amount), game.resources.bank);
    if (!(amount > 0)) return fail('The account is empty.');
    game.resources.bank -= amount;
    game.resources.cash += amount;
    return { success: true, message: `Withdrew ${money(amount)}.` };
  }

  /** Overnight money risk: fat rolls attract the feds, and the feds take accounts. */
  function processDayEnd(game) {
    const out = [];
    if (game.resources.cash > 100000) {
      const g = Math.min(6, Math.max(1, Math.round((game.resources.cash - 100000) / 60000)));
      window.Core.adjustFederal(game, g);
      out.push({ kind: 'federal', message: `Sitting on ${money(game.resources.cash)} in cash is getting noticed. Federal heat +${g}.` });
    }
    if (game.heat.federal > 80 && game.resources.bank > 0 && Math.random() < (game.heat.federal - 70) / 100) {
      const seized = Math.floor(game.resources.bank * rand(0.4, 0.8));
      game.resources.bank -= seized;
      out.push({ kind: 'seizure', message: `Federal agents froze your account and seized ${money(seized)}.`, amount: seized });
    }
    return out;
  }

  window.Economy = {
    DRUGS, DRUG_NAMES, SUPPLIERS, RECIPES, MAX_DEBT,
    generatePrices, tickMarkets, ensureMarket, getPriceTrend, quoteBuy, quoteSell, quoteMid, maxAffordable, freeSpace,
    addDrugs, removeDrugs, getQty, getQuality, getAvgCost, getInventoryCount,
    buyDrug, sellDrug,
    getAvailableSuppliers, supplierPrice, buyFromSupplier,
    canCut, cutProduct, previewCut, cookProduct, labCapacity,
    maybeCreateOrder, deliverOrder,
    borrowMoney, repayDebt, depositBank, withdrawBank, quietDepositLimit, processDayEnd
  };
})();
