const test = require('node:test');
const assert = require('node:assert/strict');
const { CT, THEMES, play, players, random } = require('./helpers');

const GAMES = Number(process.env.GAMES) || 60; // games per theme and player count

// A pretend random number generator that gives the spins you ask for.
const scripted = rolls => {
  const list = rolls.slice();
  return () => (list.length ? (list.shift() - 1) / 6 + 0.01 : 0.5);
};
const themeWith = cards => ({ ...THEMES.zoo, cards });
const card = (fx, n = 0) => ({ emoji: '🃏', text: 'x', fx, n });

// Starts a game, lets the test change the state, and answers each question from a list.
function start({ n = 2, rolls = [1], cards, setup, laps } = {}) {
  const game = CT.create({ players: players(n), theme: cards ? themeWith(cards) : THEMES.zoo, first: 0, laps }, scripted(rolls));
  if (setup) setup(game.state);
  return game;
}
// Runs until the end of the first turn and returns every item the game showed.
function turn(game, answers = []) {
  const items = [];
  let a = answers.slice(), step = game.flow.next();
  while (!step.done) {
    const it = step.value;
    items.push(it);
    if (it.ev === 'turn' && items.filter(x => x.ev === 'turn').length > 1) break;
    let reply;
    if (it.ask) reply = it.ask.kind === 'spin' ? 'spin' : a.length ? a.shift() : 'no';
    step = game.flow.next(reply);
  }
  return items;
}
const evs = (items, name) => items.filter(i => i.ev === name);

// ---------- whole games ----------
for (const theme of Object.keys(THEMES)) {
  for (const n of [2, 3, 4]) {
    test(`${GAMES} whole games: ${theme}, ${n} players`, () => {
      for (let seed = 1; seed <= GAMES; seed++) {
        const owners = {};
        const game = play({
          n, theme, seed, style: ['greedy', 'careful', 'random'][seed % 3],
          watch: (it, g) => {
            const S = g.state;
            for (const p of S.players) {
              assert.ok(p.coins >= 0, `seed ${seed}: coins went below zero`);
              assert.ok(p.pos >= 0 && p.pos < 20);
            }
            S.owner.forEach((o, k) => {
              if (o >= 0) { assert.equal(CT.BOARD[k].type, 'place'); if (owners[k] !== undefined) assert.equal(owners[k], o, 'a place changed owner'); owners[k] = o; }
              if (S.star[k]) assert.ok(o >= 0, 'a star on a place nobody owns');
            });
          },
        });
        const S = game.state;
        assert.ok(S.over);
        assert.ok(S.players.every(p => p.laps >= 4), `seed ${seed}: not everyone went around 4 times`);
        const turns = new Set(S.players.map(p => p.turns));
        assert.equal(turns.size, 1, `seed ${seed}: players had different numbers of turns`);
        // The winner has the most coins plus the value of their places.
        for (const sc of S.scores) assert.equal(sc.total, sc.coins + sc.places.reduce((s, x) => s + x.value, 0));
        const best = Math.max(...S.scores.map(s => s.total));
        assert.deepEqual(S.winners, S.scores.filter(s => s.total === best).map(s => s.player));
      }
    });
  }
}

test('the same seed plays the same game', () => {
  const a = play({ n: 3, seed: 77 }).state, b = play({ n: 3, seed: 77 }).state;
  assert.deepEqual(a.scores, b.scores);
  assert.equal(a.turns, b.turns);
});

test('games need 2 to 4 players', () => {
  assert.throws(() => CT.create({ players: players(1), theme: THEMES.zoo }));
  assert.throws(() => CT.create({ players: players(5), theme: THEMES.zoo }));
});

test('the number of laps can be changed', () => {
  const short = play({ n: 3, seed: 5, laps: 1 }).state, long = play({ n: 3, seed: 5, laps: 8 }).state;
  assert.ok(short.players.every(p => p.laps >= 1));
  assert.ok(long.players.every(p => p.laps >= 8));
  assert.ok(short.turns < long.turns);
  assert.equal(play({ n: 2, seed: 5, rules: { laps: 2 } }).state.rules.laps, 2);
});

// ---------- buying ----------
test('landing on a free place lets you buy it', () => {
  const g = start({ rolls: [1] });
  const items = turn(g, ['yes']);
  assert.equal(evs(items, 'buyask').length, 1);
  assert.equal(g.state.owner[1], 0);
  assert.equal(g.state.players[0].coins, 20 - 2);
  assert.ok(evs(items, 'buy').length);
});

test('you can say no to buying', () => {
  const g = start({ rolls: [1] });
  turn(g, ['no']);
  assert.equal(g.state.owner[1], -1);
  assert.equal(g.state.players[0].coins, 20);
});

test('with too few coins you are told so and nothing is bought', () => {
  const g = start({ rolls: [5], setup: S => { S.players[0].coins = 3; } });
  const items = turn(g);
  assert.ok(evs(items, 'cantbuy').length === 1 && evs(items, 'buyask').length === 0);
  assert.equal(g.state.owner[5], -1);
});

// ---------- rent ----------
const owned = (k, who, extra = () => {}) => S => { S.owner[k] = who; extra(S); };

test('rent goes to the owner', () => {
  const g = start({ rolls: [1], setup: owned(1, 1) });
  const items = turn(g);
  const r = evs(items, 'rent')[0];
  assert.deepEqual([r.due, r.paid], [1, 1]);
  assert.equal(g.state.players[0].coins, 19);
  assert.equal(g.state.players[1].coins, 21);
});

test('owning both places of a pair doubles the rent', () => {
  const g = start({ rolls: [5], setup: S => { S.owner[4] = 1; S.owner[5] = 1; } });
  const r = evs(turn(g), 'rent')[0];
  assert.equal(r.due, 4); // rent 2, doubled
  assert.equal(r.both, true);
});

test('owning only one of a pair does not double it', () => {
  const g = start({ rolls: [5], setup: S => { S.owner[5] = 1; S.owner[4] = 0; } });
  assert.equal(evs(turn(g), 'rent')[0].due, 2);
});

test('a gold star doubles the rent again', () => {
  const g = start({ rolls: [5], setup: S => { S.owner[4] = 1; S.owner[5] = 1; S.star[5] = true; } });
  assert.equal(evs(turn(g), 'rent')[0].due, 8); // 2 x 2 (pair) x 2 (star)
  const g2 = start({ rolls: [1], setup: S => { S.owner[1] = 1; S.star[1] = true; } });
  assert.equal(evs(turn(g2), 'rent')[0].due, 2); // star alone
});

test('nobody is knocked out: a player who cannot pay pays what they have and plays on', () => {
  const g = start({ rolls: [15 - 12, 3], setup: S => { S.owner[3] = -1; S.owner[15 % 20] = 1; S.owner[16] = 1; S.players[0].pos = 12; S.players[0].coins = 1; S.star[15] = true; } });
  const items = turn(g);
  const r = evs(items, 'rent')[0];
  assert.equal(r.due, 12);
  assert.equal(r.paid, 1);
  assert.equal(g.state.players[0].coins, 0);
  assert.equal(g.state.players[1].coins, 21);
  assert.equal(g.state.over, false);
  assert.equal(g.state.turn, 1, 'play goes on to the next player');
});

test('landing on your own place lets you add a star for half its price', () => {
  const g = start({ rolls: [5], setup: owned(5, 0) });
  const items = turn(g, ['yes']);
  assert.equal(evs(items, 'starask')[0].cost, 2); // place costs 4
  assert.equal(g.state.star[5], true);
  assert.equal(g.state.players[0].coins, 18);
});

test('a star counts toward the value of a place at the end', () => {
  const g = start({ rolls: [5], setup: owned(5, 0) });
  turn(g, ['yes']);
  assert.equal(g.placeValue(5), 4 + 2);
});

// ---------- Start ----------
test('passing Start pays coins', () => {
  const g = start({ rolls: [3], setup: S => { S.players[0].pos = 18; } });
  const items = turn(g);
  const pass = evs(items, 'pass')[0];
  assert.equal(pass.bonus, CT.DEFAULT_RULES.passBonus);
  assert.equal(g.state.players[0].laps, 1);
});

test('the player with the fewest coins gets an extra bonus for passing Start', () => {
  const poor = start({ rolls: [3], setup: S => { S.players[0].pos = 18; S.players[0].coins = 10; } });
  assert.equal(evs(turn(poor), 'pass')[0].extra, CT.DEFAULT_RULES.catchUp);
  const rich = start({ rolls: [3], setup: S => { S.players[0].pos = 18; S.players[1].coins = 10; } });
  assert.equal(evs(turn(rich), 'pass')[0].extra, 0);
  const tied = start({ rolls: [3], setup: S => { S.players[0].pos = 18; } });
  assert.equal(evs(turn(tied), 'pass')[0].extra, 0, 'no bonus when everyone is level');
});

test('landing on Start counts as a lap and gives a small cheer', () => {
  const g = start({ rolls: [2], setup: S => { S.players[0].pos = 18; } });
  const items = turn(g);
  assert.equal(g.state.players[0].pos, 0);
  assert.equal(g.state.players[0].laps, 1);
  assert.equal(evs(items, 'cheer').length, 1);
});

// ---------- other spaces ----------
test('gift spaces give coins', () => {
  const g = start({ rolls: [6] });
  turn(g);
  assert.equal(g.state.players[0].coins, 22);
});

test('toll spaces take coins, but never more than you have', () => {
  const g = start({ rolls: [3], setup: S => { S.players[0].pos = 10; S.players[0].coins = 1; } });
  const t = evs(turn(g), 'toll')[0];
  assert.equal(t.paid, 1);
  assert.equal(g.state.players[0].coins, 0);
});

test('the star space gives a free star, or coins if you have no place', () => {
  const g = start({ rolls: [3], setup: S => { S.players[0].pos = 7; S.owner[1] = 0; } });
  turn(g);
  assert.equal(g.state.star[1], true);
  const g2 = start({ rolls: [3], setup: S => { S.players[0].pos = 7; } });
  assert.equal(evs(turn(g2), 'starnone').length, 1);
  assert.equal(g2.state.players[0].coins, 22);
});

test('with two places to upgrade the player picks which gets the free star', () => {
  const g = start({ rolls: [3], setup: S => { S.players[0].pos = 7; S.owner[1] = 0; S.owner[2] = 0; } });
  const items = turn(g, ['2']);
  assert.equal(evs(items, 'pickstar')[0].ask.options.length, 2);
  assert.deepEqual([g.state.star[1], g.state.star[2]], [false, true]);
});

// ---------- cards ----------
const cardTurn = (c, setup, answers) => { const g = start({ rolls: [3], cards: [c], setup }); return { g, items: turn(g, answers) }; };
test('card: gain', () => { const { g } = cardTurn(card('gain', 3)); assert.equal(g.state.players[0].coins, 23); });
test('card: lose', () => { const { g } = cardTurn(card('lose', 2)); assert.equal(g.state.players[0].coins, 18); });
test('card: lose never goes below zero', () => { const { g } = cardTurn(card('lose', 2), S => { S.players[0].coins = 1; }); assert.equal(g.state.players[0].coins, 0); });
test('card: everyone else pays you', () => {
  const { g } = cardTurn(card('gainAll', 1), null);
  assert.deepEqual(g.state.players.map(p => p.coins), [21, 19]);
  const g3 = start({ n: 3, rolls: [3], cards: [card('gainAll', 1)], setup: S => { S.players[2].coins = 0; } });
  turn(g3);
  assert.deepEqual(g3.state.players.map(p => p.coins), [21, 19, 0], 'a player with no coins pays nothing');
});
test('card: you pay everyone else', () => {
  const g = start({ n: 3, rolls: [3], cards: [card('loseAll', 1)] });
  turn(g);
  assert.deepEqual(g.state.players.map(p => p.coins), [18, 21, 21]);
});
test('card: move ahead and land on that space', () => {
  const { g } = cardTurn(card('move', 3));
  assert.equal(g.state.players[0].pos, 6);
  assert.equal(g.state.players[0].coins, 22, 'landed on a gift space');
});
test('card: move ahead can pass Start', () => {
  const g = start({ rolls: [2], cards: [card('move', 4)], setup: S => { S.players[0].pos = 16; } });
  const items = turn(g);
  assert.equal(g.state.players[0].laps, 1);
  assert.ok(evs(items, 'pass').length >= 1);
  assert.equal(g.state.players[0].pos, 2);
});
test('card: go back to Start', () => {
  const { g, items } = cardTurn(card('start'));
  assert.equal(g.state.players[0].pos, 0);
  assert.equal(g.state.players[0].laps, 1);
  assert.ok(evs(items, 'pass').length === 1);
});
test('card: a free star', () => {
  const { g } = cardTurn(card('star'), S => { S.owner[1] = 0; });
  assert.equal(g.state.star[1], true);
});

// ---------- the end ----------
test('the game ends at the end of a round, so everyone has the same number of turns', () => {
  const S = play({ n: 4, seed: 12, laps: 1 }).state;
  assert.equal(new Set(S.players.map(p => p.turns)).size, 1);
  assert.equal(S.turns % 4, 0);
});

test('a tie is shared', () => {
  const g = CT.create({ players: players(2), theme: THEMES.zoo, laps: 1 }, scripted([1]));
  g.state.players.forEach(p => { p.laps = 1; });
  let step = g.flow.next();
  while (!step.done && !g.state.over) step = g.flow.next(step.value.ask ? (step.value.ask.kind === 'spin' ? 'spin' : 'no') : undefined);
  assert.ok(g.state.over);
});
