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
  // These tests start with player 0, so they skip the opening roll that decides the order.
  const game = CT.create({ players: players(n), theme: cards ? themeWith(cards) : THEMES.zoo, first: 0, laps, rules: { rollForOrder: false, ...rules } }, scripted(rolls));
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
    if (it.ev === 'turn' && !it.again && ++seen > count) break;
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
            if (it.ev === 'roll') { assert.ok((it.streak || 0) <= g.rules.doublesToJail); assert.equal(it.dice.length, 2); assert.ok(it.dice.every(d => d >= 1 && d <= 6)); assert.equal(it.n, it.dice[0] + it.dice[1]); }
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
  const seen = { jail: 0, doubles: 0, fine: 0, card: 0, norent: 0, stay: 0 };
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
  const g = start({ rolls: [[1, 2]], cards: [card('move', 4)], setup: S => { S.players[0].pos = 25; } });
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
  const g = start({ rolls: [[1, 2]], cards: [card('jail')], setup: S => { S.players[0].pos = 25; } });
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
  const g = start({ rolls: [[1, 2], 4, [1, 3], 3, [2, 3], 3], setup: S => { S.players[0].inJail = true; S.players[0].pos = CT.JAIL; } });
  const items = turns(g, [], 2);
  assert.equal(evs(items, 'stay')[0].left, 2);
  assert.equal(g.state.players[0].inJail, true);
  assert.equal(g.state.players[0].pos, CT.JAIL);
  const more = turns(start({ rolls: [[1, 2], 4, [1, 3], 4], setup: S => { S.players[0].inJail = true; S.players[0].pos = CT.JAIL; } }), [], 4);
  assert.deepEqual(evs(more, 'stay').map(s => s.tries), [1, 2]);
});

test('on the 3rd try without doubles you pay the fine and are free', () => {
  const g = start({ rolls: [[1, 2], 4, [1, 3], 3, [2, 3], 3], setup: S => { S.players[0].inJail = true; S.players[0].pos = CT.JAIL; } });
  const items = turns(g, [], 5);
  const free = evs(items, 'free')[0];
  assert.equal(free.how, 'fine');
  assert.equal(free.paid, CT.DEFAULT_RULES.jailFine);
  assert.equal(g.state.players[0].inJail, false);
  assert.equal(g.state.players[0].coins, 20 - CT.DEFAULT_RULES.jailFine);
  assert.equal(g.state.players[0].pos, CT.JAIL, 'free, but moves on the next turn');
});

test('the fine is only what the player has', () => {
  const g = start({ rolls: [[1, 2], 4, [1, 3], 3, [2, 3], 3], setup: S => { S.players[0].inJail = true; S.players[0].pos = CT.JAIL; S.players[0].coins = 1; } });
  const free = evs(turns(g, [], 5), 'free')[0];
  assert.equal(free.paid, 1);
  assert.equal(g.state.players[0].coins, 0);
});

test('doubles get you out, and you move on your next turn', () => {
  const g = start({ rolls: [[4, 4], 4, [1, 2], 4], setup: S => { S.players[0].inJail = true; S.players[0].pos = CT.JAIL; } });
  const items = turns(g, [], 2);
  assert.equal(evs(items, 'free')[0].how, 'doubles');
  assert.equal(g.state.players[0].inJail, false);
  assert.equal(g.state.players[0].pos, CT.JAIL, 'no move on the turn doubles are rolled');
  assert.equal(g.state.players[0].coins, 20, 'no fine for doubles');
  turns(g, [], 1);
  const g2 = start({ rolls: [[4, 4], 4, [1, 2], 4], setup: S => { S.players[0].inJail = true; S.players[0].pos = CT.JAIL; } });
  turns(g2, [], 3);
  assert.equal(g2.state.players[0].pos, CT.JAIL + 3, 'moves on the next turn');
});

test('doubles on the 3rd try are free, with no fine', () => {
  const g = start({ rolls: [[1, 2], 4, [1, 3], 3, [5, 5], 3], setup: S => { S.players[0].inJail = true; S.players[0].pos = CT.JAIL; } });
  const items = turns(g, [], 5);
  assert.equal(evs(items, 'free')[0].how, 'doubles');
  assert.equal(g.state.players[0].coins, 20);
});

test('the number of tries and the fine can be changed', () => {
  const g = start({ rolls: [[1, 2], 4, [1, 3], 4], rules: { jailTries: 2, jailFine: 5 }, setup: S => { S.players[0].inJail = true; S.players[0].pos = CT.JAIL; } });
  const free = evs(turns(g, [], 3), 'free')[0];
  assert.equal(free.how, 'fine');
  assert.equal(g.state.players[0].coins, 15);
});

// ---------- doubles ----------
test('rolling doubles gives another roll in the same turn', () => {
  // p0 rolls [2,2] and moves to 4 (no), then rolls [1,3] and moves on to 8 (just visiting). Then it is p1's turn.
  const g = start({ rolls: [[2, 2], [1, 3]], setup: S => { S.players[0].pos = 0; } });
  const items = turn(g, ['no']);
  assert.equal(evs(items, 'roll').length, 2);
  assert.equal(evs(items, 'turn').filter(t => t.again).length, 1);
  assert.equal(g.state.players[0].pos, 8);
  assert.equal(g.state.turn, 1, 'then it is the next player\'s turn');
  assert.equal(g.state.turns, 1, 'it was one turn');
  assert.equal(g.state.rolls, 2);
});

test('a roll that is not doubles ends the turn', () => {
  const g = start({ rolls: [[1, 3]] });
  const items = turn(g, ['no']);
  assert.equal(evs(items, 'roll').length, 1);
  assert.equal(g.state.turn, 1);
});

test('the extra roll can be doubles again', () => {
  const g = start({ rolls: [[1, 1], [2, 2], [1, 2]] });
  const items = turn(g, ['no', 'no', 'no']);
  assert.equal(evs(items, 'roll').length, 3);
  assert.equal(g.state.players[0].pos, 2 + 4 + 3);
  assert.equal(g.state.turn, 1);
});

test('three doubles in a row send you to jail without moving', () => {
  const g = start({ rolls: [[2, 2], [3, 3], [4, 4]] });
  const items = turn(g, ['no', 'no']);
  const p = g.state.players[0];
  assert.equal(p.inJail, true);
  assert.equal(p.pos, CT.JAIL);
  assert.equal(evs(items, 'jail')[0].why, 'doubles');
  assert.equal(evs(items, 'roll')[2].tooMany, true);
  assert.equal(p.laps, 0);
  assert.equal(p.coins, 20, 'no Start coins and no purchases');
  assert.equal(g.state.turn, 1, 'the turn ends');
  // The first two moves happened: 4 then 6 more.
  assert.equal(evs(items, 'move').map(m => m.to).join(','), '4,10');
});

test('doubles in a row are counted per turn, not across turns', () => {
  // p0: doubles, then not doubles. p1 plays. p0: doubles again, not doubles. Nobody goes to jail.
  const g = start({ rolls: [[1, 1], [1, 3], [2, 2], [1, 3], [2, 2], [1, 3]] });
  turns(g, ['no', 'no', 'no', 'no', 'no', 'no'], 3);
  assert.equal(g.state.players.some(p => p.inJail), false);
});

test('a turn that sends you to jail does not give another roll, even with doubles', () => {
  // p0 is on 20 and rolls [2,2] to land on the go-to-jail corner at 24.
  const g = start({ rolls: [[2, 2]], setup: S => { S.players[0].pos = 20; } });
  const items = turn(g);
  assert.equal(g.state.players[0].inJail, true);
  assert.equal(evs(items, 'roll').length, 1);
  assert.equal(evs(items, 'turn').filter(t => t.again).length, 0);
});

test('getting out of jail with doubles does not give another roll', () => {
  const g = start({ rolls: [[3, 3], 4], setup: S => { S.players[0].inJail = true; S.players[0].pos = CT.JAIL; } });
  const items = turn(g);
  assert.equal(evs(items, 'free')[0].how, 'doubles');
  assert.equal(evs(items, 'roll').length, 1);
  assert.equal(g.state.players[0].pos, CT.JAIL);
  assert.equal(g.state.turn, 1);
});

test('doubles can be switched off, and the number in a row can be changed', () => {
  const off = start({ rolls: [[2, 2]], rules: { doublesAgain: false } });
  assert.equal(evs(turn(off, ['no']), 'roll').length, 1);
  const two = start({ rolls: [[1, 1], [2, 2]], rules: { doublesToJail: 2 } });
  turn(two, ['no']);
  assert.equal(two.state.players[0].inJail, true);
});

test('a player who rolls doubles can still be paid rent, buy, or draw a card before the extra roll', () => {
  const g = start({ rolls: [[2, 2], [1, 2]], setup: S => { S.owner[4] = 1; } });
  const items = turn(g);
  assert.equal(evs(items, 'rent').length, 1);
  assert.equal(evs(items, 'roll').length, 2);
});

// ---------- the last lap ----------
test('the final lap is announced once, when the first player starts the last lap', () => {
  const g = start({ laps: 2, rolls: [[3, 4]], setup: S => { S.players[0].pos = 28; } });
  const items = turn(g);
  assert.equal(evs(items, 'finalLap').length, 1);
  assert.equal(evs(items, 'finalLap')[0].player, 0);
  assert.equal(g.state.finalLap, true);
  assert.ok(items.findIndex(i => i.ev === 'finalLap') > items.findIndex(i => i.ev === 'pass'), 'after the Start coins');
});

test('a one lap game is on its final lap from the start', () => {
  const g = start({ laps: 1 });
  const first = g.flow.next().value;
  assert.equal(first.ev, 'finalLap');
  assert.equal(first.atStart, true);
});

test('with 5 laps the banner comes when a player passes Start for the 4th time, not before', () => {
  const seen = [];
  for (let seed = 1; seed <= 20; seed++) {
    let announced = null;
    play({ n: 3, seed, watch: (it, g) => {
      if (it.ev === 'finalLap') { announced = Math.max(...g.state.players.map(p => p.laps)); assert.equal(g.state.players.some(p => p.laps >= 5), false); }
    } });
    seen.push(announced);
  }
  assert.ok(seen.every(x => x === 4), seen.join(','));
});

test('every game announces the final lap exactly once, before it ends', () => {
  for (let seed = 1; seed <= 30; seed++) {
    let count = 0, ended = false;
    play({ n: 2 + (seed % 3), seed, laps: 1 + (seed % 6), watch: it => { if (it.ev === 'finalLap') { count++; assert.equal(ended, false); } if (it.ev === 'end') ended = true; } });
    assert.equal(count, 1, `seed ${seed}`);
  }
});

// ---------- more cards ----------
// A game with one kind of card, so we know what is drawn. The player lands on card space 3 with a roll of 3.
const owned2 = (S, who, ...ks) => ks.forEach(k => { S.owner[k] = who; });

test('card: repairs cost more the more gold stars you own', () => {
  const none = cardTurn(card('starTax', 2), S => { owned2(S, 0, 4, 5); });
  assert.equal(none.g.state.players[0].coins, 20, 'no stars, nothing to pay');
  const one = cardTurn(card('starTax', 2), S => { owned2(S, 0, 4, 5); S.star[4] = true; });
  assert.equal(one.g.state.players[0].coins, 18);
  const three = cardTurn(card('starTax', 2), S => { owned2(S, 0, 4, 5, 10); S.star[4] = S.star[5] = S.star[10] = true; });
  assert.equal(three.g.state.players[0].coins, 14);
  const rival = cardTurn(card('starTax', 2), S => { owned2(S, 1, 4); S.star[4] = true; });
  assert.equal(rival.g.state.players[0].coins, 20, 'only your own stars count');
  const ev = evs(three.items, 'starTax')[0];
  assert.deepEqual([ev.stars, ev.due, ev.paid], [3, 6, 6]);
});
test('card: repairs never take more than you have', () => {
  const { g } = cardTurn(card('starTax', 2), S => { owned2(S, 0, 4, 5, 10); S.star[4] = S.star[5] = S.star[10] = true; S.players[0].coins = 3; });
  assert.equal(g.state.players[0].coins, 0);
});
test('card: get coins for each place you own', () => {
  const { g } = cardTurn(card('perPlace', 1), S => { owned2(S, 0, 4, 5, 10); owned2(S, 1, 11); });
  assert.equal(g.state.players[0].coins, 23);
  const none = cardTurn(card('perPlace', 1));
  assert.equal(none.g.state.players[0].coins, 20);
});
test('card: go to a named space and land there', () => {
  const { g } = cardTurn(card('goto', 16));
  assert.equal(g.state.players[0].pos, 16);
  assert.equal(g.state.players[0].coins, 22, 'the rest stop gives coins');
  assert.equal(g.state.players[0].laps, 0);
});
test('card: go to a space behind you and pass Start on the way', () => {
  const g = start({ rolls: [[1, 2]], cards: [card('goto', 12)], setup: S => { S.players[0].pos = 28; } });
  turn(g);
  assert.equal(g.state.players[0].laps, 1, 'passed Start');
  assert.equal(g.state.players[0].pos, 12);
});
test('card: nearest owned place, and you pay double rent', () => {
  // Space 4 is owned by player 1, rent 1. Double is 2.
  const { g, items } = cardTurn(card('nearestOwned'), S => { owned2(S, 1, 4); });
  assert.equal(g.state.players[0].pos, 4);
  const r = evs(items, 'rent')[0];
  assert.deepEqual([r.due, r.paid, r.mult], [2, 2, 2]);
  assert.equal(g.state.players[1].coins, 22);
});
test('card: nearest owned skips your own places and places whose owner is in jail', () => {
  const { g } = cardTurn(card('nearestOwned'), S => { owned2(S, 0, 4); owned2(S, 1, 5, 10); S.players[1].inJail = true; S.players[1].pos = CT.JAIL; });
  assert.equal(g.state.players[0].pos, 3, 'nobody to visit, so no move');
  assert.equal(g.state.players[0].coins, 22, 'coins instead');
});
test('card: nearest owned with no place owned gives coins instead', () => {
  const { g, items } = cardTurn(card('nearestOwned'));
  assert.equal(evs(items, 'nobody').length, 1);
  assert.equal(g.state.players[0].coins, 22);
});
test('card: go back 3 spaces and land there, with no Start coins', () => {
  const { g } = cardTurn(card('back', 3));
  assert.equal(g.state.players[0].pos, 0, 'back to Start');
  assert.equal(g.state.players[0].laps, 0);
  const g2 = start({ rolls: [[1, 2]], cards: [card('back', 3)], setup: S => { S.players[0].pos = 0; } });
  turn(g2);
  assert.equal(g2.state.players[0].pos, 0);
  const g3 = start({ rolls: [[2, 2]], cards: [card('back', 3)], setup: S => { S.players[0].pos = 28; } });
  turn(g3, ['no']);
  assert.ok(g3.state.players[0].laps >= 1);
});
test('card: going back from the start of the board wraps around without a lap', () => {
  const g = start({ rolls: [[1, 2]], cards: [card('back', 5)], setup: S => { S.players[0].pos = 0; } });
  turn(g);
  assert.equal(g.state.players[0].pos, 30, '3 minus 5 wraps to space 30');
  assert.equal(g.state.players[0].laps, 0);
});
test('card: going back can land on the go-to-jail corner', () => {
  // 25 + 3 = 28 is a card space. Back 4 from 28 is 24, the go-to-jail corner.
  const g2 = start({ rolls: [[1, 2]], cards: [card('back', 4)], setup: S => { S.players[0].pos = 25; } });
  turn(g2);
  assert.equal(g2.state.players[0].inJail, true, '28 minus 4 is the go-to-jail corner');
});
test('card: a get-out-of-jail-free card is kept, and it can be used', () => {
  const g = start({ rolls: [[1, 2]], cards: [card('jailFree')] });
  turn(g);
  assert.equal(g.state.players[0].jailCards, 1);
  // Later the player is in jail and is asked to use it.
  const g2 = start({ rolls: [[1, 2], 4, [2, 5]], setup: S => { S.players[0].inJail = true; S.players[0].pos = CT.JAIL; S.players[0].jailCards = 1; S.players[0].jailCardIds = [0]; } });
  const items = turn(g2, ['use']);
  assert.equal(evs(items, 'jailcardask').length, 1);
  assert.equal(evs(items, 'free')[0].how, 'card');
  assert.equal(g2.state.players[0].inJail, false);
  assert.equal(g2.state.players[0].jailCards, 0);
  assert.equal(g2.state.players[0].pos, CT.JAIL + 3, 'moves on the same turn after using the card');
});
test('card: a free card can be kept while trying for doubles', () => {
  const g = start({ rolls: [[1, 2]], setup: S => { S.players[0].inJail = true; S.players[0].pos = CT.JAIL; S.players[0].jailCards = 1; S.players[0].jailCardIds = [0]; } });
  const items = turn(g, ['keep']);
  assert.equal(g.state.players[0].inJail, true);
  assert.equal(g.state.players[0].jailCards, 1);
  assert.equal(evs(items, 'stay').length, 1);
});
test('card: a kept card is not drawn again by someone else', () => {
  const cards = [card('jailFree'), card('gain', 1), card('gain', 2)];
  const g = start({ rolls: [3, 3, 3, 3, 3, 3, 3, 3].map(() => [1, 2]), cards, setup: S => {} });
  let drawn = [];
  let step = g.flow.next(), count = 0;
  while (!step.done && count++ < 400) {
    if (step.value.ev === 'card') drawn.push(step.value.card);
    if (step.value.ev === 'turn' && step.value.player === 0 && g.state.turns > 40) break;
    const q = step.value.ask;
    step = g.flow.next(q ? (q.kind === 'roll' ? 'roll' : q.kind === 'jailcard' ? 'keep' : 'no') : undefined);
  }
  const first = drawn.indexOf(0);
  assert.ok(first >= 0);
  assert.equal(drawn.slice(first + 1).includes(0), false, 'the kept card was not drawn again');
});
test('card: swap spots with the only other player', () => {
  const { g } = cardTurn(card('swap'), S => { S.players[1].pos = 14; });
  assert.equal(g.state.players[0].pos, 14, 'at the other place');
  assert.equal(g.state.players[1].pos, 3);
});
test('card: swap lets you pick when there are several players', () => {
  const g = start({ n: 3, rolls: [3], cards: [card('swap')], setup: S => { S.players[1].pos = 14; S.players[2].pos = 18; } });
  const items = turn(g, ['2']);
  assert.equal(evs(items, 'pickplayer')[0].ask.options.length, 2);
  assert.equal(g.state.players[0].pos, 18);
  assert.equal(g.state.players[2].pos, 3);
  assert.equal(g.state.players[1].pos, 14);
});
test('card: swap cannot pick a player in jail', () => {
  const g = start({ n: 3, rolls: [3], cards: [card('swap')], setup: S => { S.players[1].inJail = true; S.players[1].pos = CT.JAIL; S.players[2].pos = 18; } });
  const items = turn(g);
  assert.equal(evs(items, 'pickplayer').length, 0, 'only one choice, so no question');
  assert.equal(g.state.players[0].pos, 18);
  assert.equal(g.state.players[1].pos, CT.JAIL);
});
test('card: swap with everyone else in jail gives a coin instead', () => {
  const { g } = cardTurn(card('swap'), S => { S.players[1].inJail = true; S.players[1].pos = CT.JAIL; });
  assert.equal(g.state.players[0].coins, 21);
  assert.equal(g.state.players[0].pos, 3);
});
test('card: give coins to the player with the fewest', () => {
  const g = start({ n: 3, rolls: [3], cards: [card('giveFewest', 2)], setup: S => { S.players[1].coins = 9; S.players[2].coins = 5; } });
  turn(g);
  assert.deepEqual(g.state.players.map(p => p.coins), [18, 9, 7]);
});
test('card: if you have the fewest coins you get one instead', () => {
  const { g, items } = cardTurn(card('giveFewest', 2), S => { S.players[0].coins = 4; });
  assert.equal(evs(items, 'giveFewest')[0].none, true);
  assert.equal(g.state.players[0].coins, 5);
});
test('card: giving only gives what you have', () => {
  const g = start({ rolls: [3], cards: [card('giveFewest', 2)], setup: S => { S.players[0].coins = 1; S.players[1].coins = 0; } });
  turn(g);
  assert.deepEqual(g.state.players.map(p => p.coins), [0, 1]);
});
test('card: take coins from the player with the most', () => {
  const g = start({ n: 3, rolls: [3], cards: [card('takeMost', 1)], setup: S => { S.players[1].coins = 30; S.players[2].coins = 25; } });
  turn(g);
  assert.deepEqual(g.state.players.map(p => p.coins), [21, 29, 25]);
});
test('card: if you already have the most, nothing happens', () => {
  const { g, items } = cardTurn(card('takeMost', 1), S => { S.players[0].coins = 40; });
  assert.equal(evs(items, 'takeMost')[0].none, true);
  assert.deepEqual(g.state.players.map(p => p.coins), [40, 20]);
});
test('card: miss your next turn', () => {
  const g = start({ rolls: [3, 4, [1, 3]], cards: [card('skip')] });
  turns(g, [], 1);
  assert.equal(g.state.players[0].skip, true);
  const items = turns(start({ rolls: [3, 4, [1, 3]], cards: [card('skip')] }), [], 3);
  assert.equal(evs(items, 'skipped').length, 1);
});
test('card: a skipped turn still counts as a turn and the game goes on', () => {
  const g = start({ n: 2, rolls: [3, [1, 2]], cards: [card('skip')] });
  const items = turns(g, [], 3);
  assert.ok(evs(items, 'skipped').length >= 1);
  assert.equal(g.state.turns >= 3, true);
  assert.equal(g.state.over, false);
});
test('card: roll again', () => {
  const g = start({ rolls: [3, [1, 3]], cards: [card('again')] });
  const items = turn(g, ['no']);
  assert.equal(evs(items, 'roll').length, 2);
  assert.equal(evs(items, 'turn').filter(t => t.again && t.bonus).length, 1);
  assert.equal(g.state.turn, 1);
});
test('card: a free place goes to the next free place ahead', () => {
  const { g, items } = cardTurn(card('freePlace'), S => { owned2(S, 1, 4); });
  assert.equal(g.state.owner[5], 0);
  assert.equal(g.state.players[0].pos, 5);
  assert.equal(g.state.players[0].coins, 20, 'for free');
  assert.equal(evs(items, 'buyask').length, 0);
});
test('card: a free place can pass Start', () => {
  const g = start({ rolls: [[1, 2]], cards: [card('freePlace')], setup: S => { S.players[0].pos = 28; for (let k = 20; k < 32; k++) if (CT.BOARD[k].type === 'place') S.owner[k] = 1; } });
  turn(g);
  assert.equal(g.state.players[0].laps, 1);
  assert.equal(g.state.owner[1], 0, 'space 1 is the next free place after Start');
});
test('card: a free place with none left gives coins', () => {
  const { g } = cardTurn(card('freePlace'), S => { CT.BOARD.forEach((s, k) => { if (s.type === 'place') S.owner[k] = 1; }); });
  assert.equal(g.state.players[0].coins, 22);
});

// A whole game with every kind of card must always end, and none of the new cards may break the rules.
test('games with all the new cards in play follow the rules', () => {
  const kinds = new Set();
  for (let seed = 1; seed <= 80; seed++) {
    play({ n: 2 + (seed % 3), seed, theme: ['zoo', 'candy', 'park', 'space'][seed % 4], watch: (it, g) => {
      kinds.add(it.ev);
      for (const p of g.state.players) {
        assert.ok(p.coins >= 0 && p.pos >= 0 && p.pos < CT.SIZE);
        assert.ok(p.jailCards >= 0 && p.jailCards <= 1, 'at most the one free card');
        if (p.inJail) assert.equal(p.pos, CT.JAIL);
      }
      // No two players hold the free card at once.
      assert.ok(g.state.players.reduce((n, p) => n + p.jailCards, 0) <= 1);
    } });
  }
  for (const k of ['starTax', 'perPlace', 'giveFewest', 'takeMost', 'keepcard', 'swap', 'skipNext', 'skipped', 'rollAgain', 'freePlace', 'back']) assert.ok(kinds.has(k), 'never saw ' + k);
});

test('later players can be given extra starting coins (off by default)', () => {
  const plain = start({ n: 3 });
  plain.flow.next();
  assert.deepEqual(plain.state.players.map(p => p.coins), [20, 20, 20]);
  const bonus = start({ n: 3, rules: { seatBonus: 1 } });
  bonus.flow.next();
  assert.deepEqual(bonus.state.players.map(p => p.coins), [20, 21, 22]);
});

// ---------- who goes first ----------
// The opening roll: everyone rolls two dice, highest first, and play follows the totals.
function openingRoll({ n = 3, rolls, rules, first = 0 }) {
  const g = CT.create({ players: players(n), theme: THEMES.zoo, first, rules }, scripted(rolls));
  const items = [];
  let step = g.flow.next();
  while (!step.done && step.value.ev !== 'turn') {
    items.push(step.value);
    step = g.flow.next(step.value.ask ? 'roll' : undefined);
  }
  return { g, items, firstTurn: step.value };
}

test('everyone rolls at the start, one at a time, in seat order', () => {
  const { items } = openingRoll({ rolls: [[1, 2], [5, 6], [3, 4]] });
  assert.deepEqual(evs(items, 'orderTurn').map(t => t.player), [0, 1, 2]);
  assert.deepEqual(evs(items, 'orderRoll').map(r => r.n), [3, 11, 7]);
  assert.equal(evs(items, 'orderRoll').every(r => r.dice.length === 2), true);
});

test('the highest roll goes first, and play follows the rolls from high to low', () => {
  const { g, items, firstTurn } = openingRoll({ rolls: [[1, 2], [5, 6], [3, 4]] });
  assert.deepEqual(g.state.order, [1, 2, 0]);
  assert.equal(g.state.first, 1);
  assert.equal(g.state.turn, 1);
  assert.equal(firstTurn.player, 1, 'the first turn is the highest roller');
  const done = evs(items, 'orderDone')[0];
  assert.deepEqual(done.order, [1, 2, 0]);
  assert.deepEqual(done.totals, { 0: 3, 1: 11, 2: 7 });
});

test('turns go round in the order of the rolls', () => {
  // Order will be [2, 0, 1]. Then each turn is a plain roll that does not move onto anything that asks.
  const g = CT.create({ players: players(3), theme: THEMES.zoo }, scripted([[1, 4], [1, 2], [6, 5], [1, 3], [1, 3], [1, 3], [1, 3], [1, 3], [1, 3]]));
  const seq = [];
  let step = g.flow.next();
  while (!step.done && seq.length < 7) {
    const it = step.value;
    if (it.ev === 'turn') seq.push(it.player);
    step = g.flow.next(it.ask ? (it.ask.kind === 'roll' ? 'roll' : 'no') : undefined);
  }
  assert.deepEqual(seq, [2, 0, 1, 2, 0, 1, 2]);
});

test('players who tie roll again, only against each other', () => {
  // p0 and p1 tie on 7, p2 rolled 3. p0 and p1 roll again: p0 rolls 5, p1 rolls 9.
  const { g, items } = openingRoll({ rolls: [[3, 4], [3, 4], [1, 2], [2, 3], [4, 5]] });
  assert.equal(evs(items, 'orderTie').length, 1);
  assert.deepEqual(evs(items, 'orderTie')[0].players, [0, 1]);
  assert.deepEqual(evs(items, 'orderTurn').map(t => [t.player, t.round]), [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1]]);
  assert.deepEqual(g.state.order, [1, 0, 2]);
});

test('a tie for last place is broken too, so the order is clear', () => {
  const { g, items } = openingRoll({ rolls: [[6, 6], [1, 2], [1, 2], [3, 4], [1, 2]] });
  assert.deepEqual(evs(items, 'orderTie')[0].players, [1, 2]);
  assert.deepEqual(g.state.order, [0, 1, 2]);
});

test('a tie can need more than one more roll, and a tie of everyone rolls everyone again', () => {
  const { g, items } = openingRoll({ n: 2, rolls: [[3, 4], [3, 4], [2, 5], [2, 5], [1, 2], [6, 5]] });
  assert.equal(evs(items, 'orderTie').length, 2);
  assert.deepEqual(g.state.order, [1, 0]);
  const all = openingRoll({ n: 3, rolls: [[2, 3], [2, 3], [2, 3], [1, 1], [3, 3], [2, 2]] });
  assert.deepEqual(evs(all.items, 'orderTie')[0].players, [0, 1, 2]);
  assert.deepEqual(all.g.state.order, [1, 2, 0]);
});

test('doubles in the opening roll count as the total and nothing more', () => {
  const { g, items } = openingRoll({ n: 2, rolls: [[3, 3], [1, 2]] });
  assert.equal(evs(items, 'orderRoll')[0].n, 6);
  assert.deepEqual(g.state.order, [0, 1]);
  assert.equal(g.state.rolls, 0, 'the opening roll is not a turn');
  assert.equal(g.state.turns, 0);
});

test('the opening roll can be switched off, and then the chosen first player goes first', () => {
  const g = CT.create({ players: players(3), theme: THEMES.zoo, first: 2, rules: { rollForOrder: false } }, scripted([]));
  const it = g.flow.next().value;
  assert.equal(it.ev, 'turn');
  assert.equal(it.player, 2);
  assert.deepEqual(g.state.order, [2, 0, 1]);
});

test('later players start with extra coins by turn order, not by seat', () => {
  const { g } = openingRoll({ rolls: [[1, 2], [5, 6], [3, 4]], rules: { seatBonus: 1 } });
  assert.deepEqual(g.state.players.map(p => p.coins), [22, 20, 21], 'order was 1, 2, 0');
});

test('the game ends at the end of a round in turn order, so everyone has the same number of turns', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const S = play({ n: 2 + (seed % 3), seed, laps: 2 }).state;
    assert.equal(new Set(S.players.map(p => p.turns)).size, 1, `seed ${seed}`);
    assert.equal(S.order.length, S.n);
    assert.equal(new Set(S.order).size, S.n, 'everyone is in the order once');
  }
});

test('every real game has an opening roll before any turn, and the first turn is the winner', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const seen = [];
    play({ n: 2 + (seed % 3), seed, watch: (it, g) => {
      seen.push(it.ev);
      if (it.ev === 'turn' && seen.filter(e => e === 'turn').length === 1) assert.equal(it.player, g.state.order[0]);
    } });
    assert.ok(seen.indexOf('orderDone') >= 0 && seen.indexOf('orderDone') < seen.indexOf('turn'), `seed ${seed}`);
    assert.equal(seen.filter(e => e === 'orderDone').length, 1);
  }
});

test('over many games, every seat goes first about equally often', () => {
  const n = 4, first = Array(n).fill(0), N = 800;
  for (let seed = 1; seed <= N; seed++) first[play({ n, seed: seed * 7, laps: 1 }).state.first]++;
  for (const c of first) assert.ok(Math.abs(c / N - 1 / n) < 0.06, first.join(' '));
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
