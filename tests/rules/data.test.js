const test = require('node:test');
const assert = require('node:assert/strict');
const { CT, THEMES } = require('./helpers');

const themes = Object.values(THEMES);
const words = text => text.split(/[^A-Za-z']+/).filter(Boolean);

test('the board has 32 spaces and every space does something', () => {
  assert.equal(CT.BOARD.length, 32);
  assert.equal(CT.SIZE, 32);
  const kinds = new Set(['start', 'place', 'card', 'gift', 'toll', 'star', 'jail', 'gojail']);
  for (const s of CT.BOARD) assert.ok(kinds.has(s.type), 'unknown space ' + s.type);
  assert.equal(CT.BOARD[0].type, 'start');
  assert.equal(CT.BOARD.filter(s => s.type === 'start').length, 1);
  assert.ok(CT.BOARD.filter(s => s.type === 'card').length >= 5);
  assert.equal(CT.BOARD.filter(s => s.type === 'jail').length, 1);
  assert.equal(CT.BOARD.filter(s => s.type === 'gojail').length, 1);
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
  assert.equal(CT.DEFAULT_RULES.laps, 5);
  assert.equal(CT.DEFAULT_RULES.dice, 2);
  assert.equal(CT.DEFAULT_RULES.jailTries, 3);
  assert.equal(CT.DEFAULT_RULES.jailFine, 3);
});

test('there are four themes, each in its own file', () => {
  assert.deepEqual(Object.keys(THEMES).sort(), ['candy', 'park', 'space', 'zoo']);
  assert.deepEqual(themes.map(t => t.name).sort(), ['Candy Town', 'Fun Park', 'Space', 'Zoo']);
});

for (const t of themes) {
  test(`theme ${t.id}: names, pictures and colors are complete`, () => {
    assert.equal(t.spaces.length, 32);
    for (const [k, s] of t.spaces.entries()) {
      assert.ok(s.name && s.name.length <= 12, `name of space ${k}`);
      assert.ok(s.emoji, `picture of space ${k}`);
    }
    assert.equal(t.tokens.length, 6);
    assert.equal(new Set(t.tokens.map(x => x.emoji)).size, 6, 'tokens are different');
    assert.equal(t.pairColors.length, CT.PAIRS);
    assert.equal(new Set(t.pairColors).size, CT.PAIRS, 'pair colors are different');
    for (const c of ['bg', 'panel', 'ink', 'accent', 'line']) assert.match(t.colors[c], /^#[0-9a-f]{6}$/i, c);
    assert.ok(t.sound.scale.length >= 5 && t.sound.root > 50);
    assert.ok(['sine', 'triangle', 'square', 'sawtooth'].includes(t.sound.wave));
    // The card spaces have a card name, places inside a pair have different names.
    // The jail and the go-to-jail corner have their own names.
    assert.notEqual(t.spaces[CT.JAIL].name, t.spaces[CT.GO_JAIL].name);
    const names = CT.BOARD.map((s, k) => (s.type === 'place' ? t.spaces[k].name : null)).filter(Boolean);
    assert.equal(new Set(names).size, 16, 'place names are different');
  });

  test(`theme ${t.id}: 30 to 40 cards with short words and a picture each, two that send you to jail`, () => {
    assert.equal(t.cards.filter(c => c.fx === 'jail').length, 2);
    assert.ok(t.cards.length >= 30 && t.cards.length <= 40, `${t.cards.length} cards`);
    // Every kind of card is in every theme.
    for (const fx of CT.CARD_FX) assert.ok(t.cards.some(c => c.fx === fx), `no ${fx} card`);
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

for (const t of themes) {
  test(`theme ${t.id}: the music has chords, bass, a melody and drums`, () => {
    const m = t.sound.music;
    assert.ok(m.bpm >= 90 && m.bpm <= 160, 'bpm');
    assert.equal(m.prog.length, 4, 'four chords');
    for (const c of m.prog) assert.equal(c.length, 3, 'three notes in a chord');
    assert.equal(m.bassLine.length, 8);
    for (const b of m.bassLine) assert.ok([-1, 0, 1, 2].includes(b));
    assert.equal(m.melody.length, 32, 'four bars of eight steps');
    assert.ok(m.melody.filter(x => x != null).length >= 18, 'a busy enough melody');
    assert.ok(['march', 'light', 'carnival', 'drive'].includes(m.drums));
    assert.ok(['sine', 'triangle', 'square', 'sawtooth'].includes(m.lead) && ['sine', 'triangle', 'square', 'sawtooth'].includes(m.bass));
    assert.ok(m.root > 100 && m.leadGain > 0);
  });
}

test('the four themes have four different tunes', () => {
  const tunes = new Set(themes.map(t => JSON.stringify(t.sound.music.melody)));
  assert.equal(tunes.size, 4);
  assert.equal(new Set(themes.map(t => t.sound.music.drums)).size, 4);
});

for (const t of themes) {
  test(`theme ${t.id}: cards that send you somewhere name that space`, () => {
    for (const c of t.cards.filter(c => c.fx === 'goto')) {
      assert.ok(c.n >= 0 && c.n < CT.SIZE, 'a space on the board');
      assert.ok(c.text.includes(t.spaces[c.n].name), `"${c.text}" should say ${t.spaces[c.n].name}`);
    }
  });
}

test('the cards are fair: coin cards balance out, and there are not too many that hurt', () => {
  const t = themes[0];
  const hurts = t.cards.filter(c => ['lose', 'loseAll', 'starTax', 'back', 'skip', 'jail', 'takeMost'].includes(c.fx)).length;
  const helps = t.cards.filter(c => ['gain', 'gainAll', 'perPlace', 'star', 'jailFree', 'again', 'freePlace', 'start', 'goto', 'nearestOwned', 'swap'].includes(c.fx)).length;
  assert.ok(hurts <= helps, `${hurts} hurt, ${helps} help`);
});

test('there are release notes for the version in package.json', () => {
  const fs = require('node:fs'), path = require('node:path');
  const version = require('../../package.json').version;
  const file = path.join(__dirname, '..', '..', 'docs', 'release-notes', `v${version}.md`);
  assert.ok(fs.existsSync(file), `write docs/release-notes/v${version}.md before you tag the release`);
  const text = fs.readFileSync(file, 'utf8');
  assert.ok(text.length > 800, 'the release notes say something');
  for (const part of ['Play it', 'What is in this version', 'Good to know']) assert.ok(text.includes(part), `the notes have a "${part}" part`);
});

test('the changelog has a heading for the version in package.json', () => {
  const text = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', '..', 'CHANGELOG.md'), 'utf8');
  assert.match(text, new RegExp('## ' + require('../../package.json').version.replace(/\./g, '\\.')));
});
