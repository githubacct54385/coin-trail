const test = require('node:test');
const assert = require('node:assert/strict');
const { CT, THEMES } = require('./helpers');

const themes = Object.values(THEMES);
const words = text => text.split(/[^A-Za-z']+/).filter(Boolean);

test('the board has 20 spaces and every space does something', () => {
  assert.equal(CT.BOARD.length, 20);
  assert.equal(CT.SIZE, 20);
  const kinds = new Set(['start', 'place', 'card', 'gift', 'toll', 'star']);
  for (const s of CT.BOARD) assert.ok(kinds.has(s.type), 'unknown space ' + s.type);
  assert.equal(CT.BOARD[0].type, 'start');
  assert.equal(CT.BOARD.filter(s => s.type === 'start').length, 1);
  assert.ok(CT.BOARD.filter(s => s.type === 'card').length >= 3);
  assert.ok(CT.BOARD.some(s => s.type === 'star'));
});

test('places cost 2 to 6, rent is 1 to 3, and they come in pairs', () => {
  const places = CT.BOARD.map((s, k) => ({ ...s, k })).filter(s => s.type === 'place');
  assert.equal(places.length, CT.PAIRS * 2);
  for (const p of places) {
    assert.ok(p.cost >= 2 && p.cost <= 6, `cost of space ${p.k}`);
    assert.ok(p.rent >= 1 && p.rent <= 3, `rent of space ${p.k}`);
  }
  for (let pair = 0; pair < CT.PAIRS; pair++) assert.equal(places.filter(p => p.pair === pair).length, 2, `pair ${pair}`);
});

test('the numbers match the rules doc', () => {
  assert.equal(CT.DEFAULT_RULES.startCoins, 20);
  assert.equal(CT.DEFAULT_RULES.laps, 4);
});

test('there are four themes, each in its own file', () => {
  assert.deepEqual(Object.keys(THEMES).sort(), ['candy', 'park', 'space', 'zoo']);
  assert.deepEqual(themes.map(t => t.name).sort(), ['Candy Town', 'Fun Park', 'Space', 'Zoo']);
});

for (const t of themes) {
  test(`theme ${t.id}: names, pictures and colors are complete`, () => {
    assert.equal(t.spaces.length, 20);
    for (const [k, s] of t.spaces.entries()) {
      assert.ok(s.name && s.name.length <= 12, `name of space ${k}`);
      assert.ok(s.emoji, `picture of space ${k}`);
    }
    assert.equal(t.tokens.length, 6);
    assert.equal(new Set(t.tokens.map(x => x.emoji)).size, 6, 'tokens are different');
    assert.equal(t.pairColors.length, CT.PAIRS);
    assert.equal(new Set(t.pairColors).size, CT.PAIRS, 'pair colors are different');
    for (const c of ['bg', 'panel', 'ink', 'accent', 'line']) assert.match(t.colors[c], /^#[0-9a-f]{6}$/i, c);
    assert.ok(t.sound.scale.length >= 5 && t.sound.root > 50 && t.sound.bpm > 40);
    assert.ok(['sine', 'triangle', 'square', 'sawtooth'].includes(t.sound.wave));
    // The card spaces have a card name, places inside a pair have different names.
    const names = CT.BOARD.map((s, k) => (s.type === 'place' ? t.spaces[k].name : null)).filter(Boolean);
    assert.equal(new Set(names).size, 10, 'place names are different');
  });

  test(`theme ${t.id}: 15 to 20 cards with short words and a picture each`, () => {
    assert.ok(t.cards.length >= 15 && t.cards.length <= 20, `${t.cards.length} cards`);
    for (const c of t.cards) {
      assert.ok(c.emoji, 'card picture: ' + c.text);
      assert.ok(CT.CARD_FX.includes(c.fx), 'card effect ' + c.fx);
      assert.ok(c.text.length <= 32, 'card text is short: ' + c.text);
      for (const w of words(c.text)) assert.ok(w.length <= 9, `"${w}" is a long word on card "${c.text}"`);
    }
  });

  test(`theme ${t.id}: place and space names use short words`, () => {
    for (const s of t.spaces) for (const w of words(s.name)) assert.ok(w.length <= 9, `"${w}" in "${s.name}"`);
  });
}

test('every theme has the same cards, so the rules are the same', () => {
  const shape = t => t.cards.map(c => `${c.fx}:${c.n}`);
  for (const t of themes) assert.deepEqual(shape(t), shape(themes[0]), t.id);
});

test('cards are fair: coins in and out roughly cancel', () => {
  const net = themes[0].cards.reduce((s, c) => s + (c.fx === 'gain' ? c.n : c.fx === 'lose' ? -c.n : 0), 0);
  assert.ok(Math.abs(net) <= 8, 'net coins from single-player cards: ' + net);
});

test('no copied names or phrases from any known commercial game', () => {
  const banned = ['go to jail', 'get out of jail', 'community chest', 'boardwalk', 'park place', 'pass go', 'collect $200', 'free parking', 'chance card', 'mr. ', 'mediterranean', 'baltic'];
  for (const t of themes) {
    const all = JSON.stringify([t.name, t.tagline, t.spaces, t.cards, t.tokens]).toLowerCase();
    for (const b of banned) assert.ok(!all.includes(b), `${t.id} has "${b}"`);
  }
});
