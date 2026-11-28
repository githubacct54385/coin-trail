const test = require('node:test');
const assert = require('node:assert/strict');
const { CT, THEMES, play, players } = require('./helpers');

const GAMES = Number(process.env.GAMES) || 40; // games per theme and player count

// A pretend random number generator that gives the dice you ask for.
// A roll is a total (a total that is not doubles is used, except 2 and 12) or a pair like [3, 3].
const split = s => (Array.isArray(s) ? s : s === 2 ? [1, 1] : s === 12 ? [6, 6] : s % 2 ? [(s - 1) / 2, (s + 1) / 2] : [s / 2 - 1, s / 2 + 1]);
const scripted = rolls => {
  const list = rolls.flatMap(split);
  return () => (list.length ? (list.shift() - 1) / 6 + 0.01 : 0.5);
};
const themeWith = cards => ({ ...THEMES.zoo, cards });
const card = (fx, n = 0) => ({ emoji: '🃏', text: 'x', fx, n });

// The spaces, for reading the tests: 0 Start, 1-2 pair, 3 card, 4-5 pair, 6 gift 2, 7 toll 2, 8 JAIL,
// 9 card, 10-11 pair, 12 star, 13-14 pair, 15 card, 16 gift 2, 17-18 pair, 19 gift 1, 20-21 pair,
// 22 toll 1, 23 card, 24 GO TO JAIL, 25 gift 2, 26-27 pair, 28 card, 29-30 pair, 31 card.

// Starts a game, lets the test change the state, and answers each question from a list.
function start({ n = 2, rolls = [4], cards, setup, laps, rules } = {}) {
  const game = CT.create({ players: players(n), theme: cards ? themeWith(cards) : THEMES.zoo, first: 0, laps, rules }, scripted(rolls));
  if (setup) setup(game.state);
  return game;
}
// Plays `count` turns and returns every item the game showed.
function turns(game, answers = [], count = 1) {
  const items = [];
  const a = answers.slice();
  let step = game.flow.next(), seen = 0;
  while (!step.done) {
    const it = step.value;
    if (it.ev === 'turn' && ++seen > count) break;
    items.push(it);
    let reply;
    if (it.ask) reply = it.ask.kind === 'roll' ? 'roll' : a.length ? a.shift() : 'no';
    step = game.flow.next(reply);
  }
  return items;
}
const turn = (game, answers) => turns(game, answers, 1);
const evs = (items, name) => items.filter(i => i.ev === name);
const jailed = (S, i) => S.players[i].inJail;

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
              assert.ok(p.pos >= 0 && p.pos < CT.SIZE);
              if (p.inJail) { assert.equal(p.pos, CT.JAIL, 'a player in jail is at the jail'); assert.ok(p.tries >= 0 && p.tries <= g.rules.jailTries); }
            }
            if (it.ev === 'rent') assert.equal(S.players[it.to].inJail, false, `seed ${seed}: rent paid to a player in jail`);
            if (it.ev === 'roll') { assert.equal(it.dice.length, 2); assert.ok(it.dice.every(d => d >= 1 && d <= 6)); assert.equal(it.n, it.dice[0] + it.dice[1]); }
            S.owner.forEach((o, k) => {
              if (o >= 0) { assert.equal(CT.BOARD[k].type, 'place'); if (owners[k] !== undefined) assert.equal(owners[k], o, 'a place changed owner'); owners[k] = o; }
              if (S.star[k]) assert.ok(o >= 0, 'a star on a place nobody owns');
            });
          },
        });
        const S = game.state;
        assert.ok(S.over);
        assert.ok(S.players.every(p => p.laps >= CT.DEFAULT_RULES.laps), `seed ${seed}: not everyone went around ${CT.DEFAULT_RULES.laps} times`);
        assert.equal(new Set(S.players.map(p => p.turns)).size, 1, `seed ${seed}: players had different numbers of turns`);
        for (const sc of S.scores) assert.equal(sc.total, sc.coins + sc.places.reduce((s, x) => s + x.value, 0));
        const best = Math.max(...S.scores.map(s => s.total));
        assert.deepEqual(S.winners, S.scores.filter(s => s.total === best).map(s => s.player));
      }
    });
  }
}

test('jail is used in real games: players go in, get out by doubles or by paying', () => {
  const seen = { jail: 0, doubles: 0, fine: 0, norent: 0, stay: 0 };
  for (let seed = 1; seed <= 60; seed++) play({ n: 4, seed, watch: it => {
    if (it.ev === 'jail') seen.jail++;
    if (it.ev === 'free') seen[it.how]++;
    if (it.ev === 'norent') seen.norent++;
    if (it.ev === 'stay') seen.stay++;
  } });
  for (const [k, v] of Object.entries(seen)) assert.ok(v > 0, `never saw ${k}`);
});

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

test('two dice are rolled each turn', () => {
  const g = start({ rolls: [[2, 5]] });
  const r = evs(turn(g), 'roll')[0];
  assert.deepEqual(r.dice, [2, 5]);
  assert.equal(r.n, 7);
  assert.equal(g.state.players[0].pos, 7);
});

// ---------- buying ----------
test('landing on a free place lets you buy it', () => {
  const g = start({ rolls: [4] });
  const items = turn(g, ['yes']);
  assert.equal(evs(items, 'buyask').length, 1);
  assert.equal(g.state.owner[4], 0);
  assert.equal(g.state.players[0].coins, 20 - 2);
  assert.ok(evs(items, 'buy').length);
});

test('you can say no to buying', () => {
  const g = start({ rolls: [4] });
  turn(g, ['no']);
  assert.equal(g.state.owner[4], -1);
  assert.equal(g.state.players[0].coins, 20);
});

test('with too few coins you are told so and nothing is bought', () => {
  const g = start({ rolls: [4], setup: S => { S.players[0].coins = 1; } });
  const items = turn(g);
  assert.ok(evs(items, 'cantbuy').length === 1 && evs(items, 'buyask').length === 0);
  assert.equal(g.state.owner[4], -1);
});

// ---------- rent ----------
test('rent goes to the owner', () => {
  const g = start({ rolls: [4], setup: S => { S.owner[4] = 1; } });
  const r = evs(turn(g), 'rent')[0];
  assert.deepEqual([r.due, r.paid], [1, 1]);
  assert.equal(g.state.players[0].coins, 19);
  assert.equal(g.state.players[1].coins, 21);
});

test('owning both places of a pair doubles the rent', () => {
  const g = start({ rolls: [11], setup: S => { S.owner[10] = 1; S.owner[11] = 1; } });
  const r = evs(turn(g), 'rent')[0];
  assert.equal(r.due, 4); // rent 2, doubled
  assert.equal(r.both, true);
});

test('owning only one of a pair does not double it', () => {
  const g = start({ rolls: [11], setup: S => { S.owner[11] = 1; S.owner[10] = 0; } });
  assert.equal(evs(turn(g), 'rent')[0].due, 2);
});

test('a gold star doubles the rent again', () => {
  const g = start({ rolls: [11], setup: S => { S.owner[10] = 1; S.owner[11] = 1; S.star[11] = true; } });
  assert.equal(evs(turn(g), 'rent')[0].due, 8); // 2 x 2 (pair) x 2 (star)
  const g2 = start({ rolls: [4], setup: S => { S.owner[4] = 1; S.star[4] = true; } });
  assert.equal(evs(turn(g2), 'rent')[0].due, 2); // star alone
});

test('nobody is knocked out: a player who cannot pay pays what they have and plays on', () => {
  const g = start({ rolls: [6], setup: S => { S.owner[26] = 1; S.owner[27] = 1; S.star[26] = true; S.players[0].pos = 20; S.players[0].coins = 1; } });
  const r = evs(turn(g), 'rent')[0];
  assert.equal(r.due, 12);
  assert.equal(r.paid, 1);
  assert.equal(g.state.players[0].coins, 0);
  assert.equal(g.state.players[1].coins, 21);
  assert.equal(g.state.over, false);
  assert.equal(g.state.turn, 1, 'play goes on to the next player');
});

test('landing on your own place lets you add a star for half its price', () => {
  const g = start({ rolls: [11], setup: S => { S.owner[11] = 0; } });
  const items = turn(g, ['yes']);
  assert.equal(evs(items, 'starask')[0].cost, 2); // place costs 3, half rounded up
  assert.equal(g.state.star[11], true);
  assert.equal(g.state.players[0].coins, 18);
});

test('a star counts toward the value of a place at the end', () => {
  const g = start({ rolls: [11], setup: S => { S.owner[11] = 0; } });
  turn(g, ['yes']);
  assert.equal(g.placeValue(11), 3 + 2);
});

// ---------- Start ----------
test('passing Start pays coins', () => {
  const g = start({ rolls: [6], setup: S => { S.players[0].pos = 28; } });
  const pass = evs(turn(g), 'pass')[0];
  assert.equal(pass.bonus, CT.DEFAULT_RULES.passBonus);
  assert.equal(g.state.players[0].laps, 1);
});

test('the player with the fewest coins gets an extra bonus for passing Start', () => {
  const poor = start({ rolls: [6], setup: S => { S.players[0].pos = 28; S.players[0].coins = 10; } });
  assert.equal(evs(turn(poor), 'pass')[0].extra, CT.DEFAULT_RULES.catchUp);
  const rich = start({ rolls: [6], setup: S => { S.players[0].pos = 28; S.players[1].coins = 10; } });
  assert.equal(evs(turn(rich), 'pass')[0].extra, 0);
  const tied = start({ rolls: [6], setup: S => { S.players[0].pos = 28; } });
  assert.equal(evs(turn(tied), 'pass')[0].extra, 0, 'no bonus when everyone is level');
});

test('landing on Start counts as a lap and gives a small cheer', () => {
  const g = start({ rolls: [4], setup: S => { S.players[0].pos = 28; } });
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

test('the rest stop in the corner gives coins', () => {
  const g = start({ rolls: [4], setup: S => { S.players[0].pos = 12; } });
  turn(g);
  assert.equal(g.state.players[0].pos, 16);
  assert.equal(g.state.players[0].coins, 22);
});

test('toll spaces take coins, but never more than you have', () => {
  const g = start({ rolls: [4], setup: S => { S.players[0].pos = 3; S.players[0].coins = 1; } });
  const t = evs(turn(g), 'toll')[0];
  assert.equal(t.paid, 1);
  assert.equal(g.state.players[0].coins, 0);
});

test('the star space gives a free star, or coins if you have no place', () => {
  const g = start({ rolls: [5], setup: S => { S.players[0].pos = 7; S.owner[1] = 0; } });
  turn(g);
  assert.equal(g.state.star[1], true);
  const g2 = start({ rolls: [5], setup: S => { S.players[0].pos = 7; } });
  assert.equal(evs(turn(g2), 'starnone').length, 1);
  assert.equal(g2.state.players[0].coins, 22);
});

test('with two places to upgrade the player picks which gets the free star', () => {
  const g = start({ rolls: [5], setup: S => { S.players[0].pos = 7; S.owner[1] = 0; S.owner[2] = 0; } });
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
  const g = start({ rolls: [2], cards: [card('move', 4)], setup: S => { S.players[0].pos = 26; } });
  const items = turn(g);
  assert.equal(g.state.players[0].laps, 1);
  assert.ok(evs(items, 'pass').length >= 1);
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

// ---------- jail ----------
test('the go-to-jail corner is opposite the jail', () => {
  assert.equal(CT.BOARD[CT.JAIL].type, 'jail');
  assert.equal(CT.BOARD[CT.GO_JAIL].type, 'gojail');
  assert.equal((CT.JAIL + CT.SIZE / 2) % CT.SIZE, CT.GO_JAIL);
});

test('landing on the go-to-jail corner sends you to jail, with no Start coins', () => {
  const g = start({ rolls: [4], setup: S => { S.players[0].pos = 20; } });
  const items = turn(g);
  const p = g.state.players[0];
  assert.equal(p.inJail, true);
  assert.equal(p.pos, CT.JAIL);
  assert.equal(p.laps, 0);
  assert.equal(p.coins, 20);
  assert.equal(evs(items, 'jail')[0].why, 'corner');
});

test('a surprise card can send you to jail', () => {
  const { g, items } = cardTurn(card('jail'));
  assert.equal(g.state.players[0].inJail, true);
  assert.equal(g.state.players[0].pos, CT.JAIL);
  assert.equal(evs(items, 'jail')[0].why, 'card');
});

test('passing Start on the way to jail does not pay', () => {
  const g = start({ rolls: [2], cards: [card('jail')], setup: S => { S.players[0].pos = 26; } });
  turn(g);
  assert.equal(g.state.players[0].coins, 20);
  assert.equal(g.state.players[0].laps, 0);
});

test('landing on the jail corner when you are free is just visiting', () => {
  const g = start({ rolls: [4], setup: S => { S.players[0].pos = 4; } });
  const items = turn(g);
  assert.equal(evs(items, 'visit').length, 1);
  assert.equal(g.state.players[0].inJail, false);
  assert.equal(g.state.players[0].coins, 21);
});

test('a player in jail does not collect rent', () => {
  // Player 0 owns space 4 and is in jail. Player 1 lands there and pays nothing.
  const g = start({ rolls: [[1, 2], 4], setup: S => { S.owner[4] = 0; S.players[0].inJail = true; S.players[0].pos = CT.JAIL; } });
  const items = turns(g, [], 2);
  assert.equal(evs(items, 'norent').length, 1);
  assert.equal(evs(items, 'rent').length, 0);
  assert.equal(g.state.players[1].coins, 20);
  assert.equal(g.state.players[0].coins, 20);
});

test('once out of jail, rent is paid again', () => {
  const g = start({ rolls: [[3, 3], 4], setup: S => { S.owner[4] = 0; S.players[0].inJail = true; S.players[0].pos = CT.JAIL; } });
  const items = turns(g, [], 2);
  assert.equal(evs(items, 'rent').length, 1);
  assert.equal(g.state.players[0].coins, 21);
});

test('in jail you get 3 tries, one each turn, and you do not move while trying', () => {
  // p0 tries (no doubles), p1 moves, p0 tries, p1 moves, p0 tries (last), p1 moves
  const g = start({ rolls: [[1, 2], 2, [1, 3], 2, [2, 3], 2], setup: S => { S.players[0].inJail = true; S.players[0].pos = CT.JAIL; } });
  const items = turns(g, [], 2);
  assert.equal(evs(items, 'stay')[0].left, 2);
  assert.equal(g.state.players[0].inJail, true);
  assert.equal(g.state.players[0].pos, CT.JAIL);
  const more = turns(start({ rolls: [[1, 2], 2, [1, 3], 2], setup: S => { S.players[0].inJail = true; S.players[0].pos = CT.JAIL; } }), [], 4);
  assert.deepEqual(evs(more, 'stay').map(s => s.tries), [1, 2]);
});

test('on the 3rd try without doubles you pay the fine and are free', () => {
  const g = start({ rolls: [[1, 2], 2, [1, 3], 2, [2, 3], 2], setup: S => { S.players[0].inJail = true; S.players[0].pos = CT.JAIL; } });
  const items = turns(g, [], 5);
  const free = evs(items, 'free')[0];
  assert.equal(free.how, 'fine');
  assert.equal(free.paid, CT.DEFAULT_RULES.jailFine);
  assert.equal(g.state.players[0].inJail, false);
  assert.equal(g.state.players[0].coins, 20 - CT.DEFAULT_RULES.jailFine);
  assert.equal(g.state.players[0].pos, CT.JAIL, 'free, but moves on the next turn');
});

test('the fine is only what the player has', () => {
  const g = start({ rolls: [[1, 2], 2, [1, 3], 2, [2, 3], 2], setup: S => { S.players[0].inJail = true; S.players[0].pos = CT.JAIL; S.players[0].coins = 1; } });
  const free = evs(turns(g, [], 5), 'free')[0];
  assert.equal(free.paid, 1);
  assert.equal(g.state.players[0].coins, 0);
});

test('doubles get you out, and you move on your next turn', () => {
  const g = start({ rolls: [[4, 4], 2, [1, 2], 2], setup: S => { S.players[0].inJail = true; S.players[0].pos = CT.JAIL; } });
  const items = turns(g, [], 2);
  assert.equal(evs(items, 'free')[0].how, 'doubles');
  assert.equal(g.state.players[0].inJail, false);
  assert.equal(g.state.players[0].pos, CT.JAIL, 'no move on the turn doubles are rolled');
  assert.equal(g.state.players[0].coins, 20, 'no fine for doubles');
  turns(g, [], 1);
  const g2 = start({ rolls: [[4, 4], 2, [1, 2], 2], setup: S => { S.players[0].inJail = true; S.players[0].pos = CT.JAIL; } });
  turns(g2, [], 3);
  assert.equal(g2.state.players[0].pos, CT.JAIL + 3, 'moves on the next turn');
});

test('doubles on the 3rd try are free, with no fine', () => {
  const g = start({ rolls: [[1, 2], 2, [1, 3], 2, [5, 5], 2], setup: S => { S.players[0].inJail = true; S.players[0].pos = CT.JAIL; } });
  const items = turns(g, [], 5);
  assert.equal(evs(items, 'free')[0].how, 'doubles');
  assert.equal(g.state.players[0].coins, 20);
});

test('the number of tries and the fine can be changed', () => {
  const g = start({ rolls: [[1, 2], 2, [1, 3], 2], rules: { jailTries: 2, jailFine: 5 }, setup: S => { S.players[0].inJail = true; S.players[0].pos = CT.JAIL; } });
  const free = evs(turns(g, [], 3), 'free')[0];
  assert.equal(free.how, 'fine');
  assert.equal(g.state.players[0].coins, 15);
});

test('doubles outside jail are just a roll', () => {
  const g = start({ rolls: [[3, 3]] });
  const items = turn(g);
  assert.equal(g.state.players[0].pos, 6);
  assert.equal(evs(items, 'jail').length, 0);
});

// ---------- the end ----------
test('the game ends at the end of a round, so everyone has the same number of turns', () => {
  const S = play({ n: 4, seed: 12, laps: 1 }).state;
  assert.equal(new Set(S.players.map(p => p.turns)).size, 1);
  assert.equal(S.turns % 4, 0);
});

test('a player stuck in jail does not stop the game from ending', () => {
  const S = play({ n: 2, seed: 3, laps: 2, rules: { jailTries: 3 } }).state;
  assert.ok(S.over);
});
