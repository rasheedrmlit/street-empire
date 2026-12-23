// Loads the browser modules into Node so the rules can be tested without a page.
const path = require('path');
const store = {};
global.window = global;
global.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
Object.defineProperty(global, 'Audio', { value: null, writable: true, configurable: true });
for (const f of ['core', 'world', 'economy', 'combat', 'npcs', 'story', 'progression', 'phone', 'cartel', 'ladder', 'engine']) require(path.join(__dirname, '../public/js', f + '.js'));

/** Resolve every queued event the way a cautious player would. */
function drain(game, events) {
  const log = [];
  const queue = [...(events || [])];
  while (queue.length) {
    const e = queue.shift();
    log.push(e.type);
    if (game.gameOver && e.type !== 'gameover') continue;
    if (e.type === 'encounter') {
      const enc = e.encounter;
      const best = enc.options.filter((o) => o.cost <= game.resources.cash).sort((a, b) => b.chance - a.chance)[0];
      let r;
      if (best.action === 'fight') {
        Engine.startFight(game, enc);
        do { r = game.character.health < 25 ? Engine.fleeFight(game, enc) : Engine.fightRound(game, enc, 'strike'); } while (!r.done);
        r = r.result;
      } else r = Engine.actOnEncounter(game, enc, best.action);
      queue.push(...(r.events || []));
    } else if (e.type === 'dilemma') queue.push(...Engine.chooseDilemma(game, e.dilemma.id, 1).events);
    else if (e.type === 'beat' && e.choices) Engine.chooseBeat(game, e.id, e.choices.findIndex((c) => !c.locked));
  }
  return log;
}
module.exports = { store, drain };
