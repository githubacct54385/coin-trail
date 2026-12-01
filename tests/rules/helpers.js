const assert = require('node:assert/strict');
const CT = require('../../js/engine.js');

const THEMES = {
  zoo: require('../../themes/zoo.js'),
  candy: require('../../themes/candy.js'),
  park: require('../../themes/park.js'),
  space: require('../../themes/space.js'),
};

// The same seed always gives the same game, so a failing game can be played again.
function random(seed) {
  let s = (Math.abs(Math.floor(seed)) % 2147483646) + 1;
  const next = () => (s = (s * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < 12; i++) next(); // the first numbers from a small seed are all small, so skip them
  return next;
}

const players = n => Array.from({ length: n }, (_, i) => ({ name: 'p' + i, token: String(i) }));

// Ways a pretend player can choose. Each one gets the question and the game.
const STYLES = {
  // Buys every place it can afford, and every star.
  greedy: () => 'yes',
  // Keeps a few coins in hand.
  careful: (q, g) => {
    const p = g.state.players[q.player];
    const cost = q.kind === 'buy' ? q.cost : g.starPrice(q.space);
    return p.coins - cost >= 4 ? 'yes' : 'no';
  },
  // Says yes or no by chance.
  random: (q, g, rng) => (rng() < 0.6 ? 'yes' : 'no'),
};

// Plays a whole game. choose(question, game) returns an option id; watch(item, game) sees every item.
function play({ n = 2, theme = 'zoo', seed = 1, laps, rules, style = 'greedy', styles, watch } = {}) {
  const rng = random(seed);
  const game = CT.create({ players: players(n), theme: THEMES[theme], first: seed % n, laps, rules }, rng);
  let step = game.flow.next(), steps = 0;
  while (!step.done) {
    assert.ok(++steps < 50000, `game ${seed} never ended`);
    const item = step.value, q = item.ask;
    if (watch) watch(item, game);
    let answer;
    if (q) {
      if (q.kind === 'roll') answer = 'roll';
      else if (q.kind === 'pickstar' || q.kind === 'pickplayer') answer = q.options[Math.floor(rng() * q.options.length)].id;
      else if (q.kind === 'jailcard') answer = rng() < 0.7 ? 'use' : 'keep';
      else answer = STYLES[(styles && styles[q.player]) || style](q, game, rng);
    }
    step = game.flow.next(answer);
  }
  assert.ok(game.state.over);
  return game;
}

module.exports = { CT, THEMES, play, players, random, STYLES };
