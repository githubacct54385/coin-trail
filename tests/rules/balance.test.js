const test = require('node:test');
const assert = require('node:assert/strict');
const { play } = require('./helpers');

// These checks keep the numbers in the range the rules doc promises. Run `npm run simulate` to see more.
const GAMES = Number(process.env.GAMES) || 400;
const THEME_IDS = ['zoo', 'candy', 'park', 'space'];

function many(n, laps) {
  const turns = [], wins = Array(n).fill(0), totals = [];
  let ties = 0, short = 0, rents = 0;
  for (let g = 0; g < GAMES; g++) {
    const game = play({ n, seed: 1000 + g, laps, theme: THEME_IDS[g % 4], style: ['greedy', 'careful', 'random'][g % 3],
      watch: it => { if (it.ev === 'rent') { rents++; if (it.paid < it.due) short++; } } });
    const S = game.state;
    turns.push(S.rolls); // rolls, because doubles give extra rolls in a turn
    if (S.winners.length === 1) wins[(S.winners[0] - S.first + n) % n]++; else ties++; // by turn order
    totals.push(...S.scores.map(s => s.total));
  }
  return { avg: turns.reduce((a, b) => a + b, 0) / GAMES, min: Math.min(...turns), max: Math.max(...turns), wins, ties, short: short / Math.max(1, rents), totals };
}

test('a 4-player game takes about 30 minutes (about 150 rolls at 12 seconds each)', () => {
  const r = many(4);
  assert.ok(r.avg >= 120 && r.avg <= 165, `average turns ${r.avg}`);
});

test('a 2-player game is shorter, and a 3-player game is in between', () => {
  const two = many(2), three = many(3);
  assert.ok(two.avg < three.avg && three.avg < 125, `${two.avg} ${three.avg}`);
});

test('no place in the turn order has a big advantage (the first player has a small one)', () => {
  for (const n of [2, 3, 4]) {
    const r = many(n);
    const fair = 1 / n;
    for (const w of r.wins) assert.ok(Math.abs(w / GAMES - fair) < 0.1, `${n} players: win shares ${r.wins.join(' ')}`);
  }
});

test('ties are rare, and coins are rarely too short to pay rent', () => {
  const r = many(4);
  assert.ok(r.ties / GAMES < 0.08, `ties ${r.ties}`);
  assert.ok(r.short < 0.12, `rent short ${r.short}`);
});

test('more laps make a longer game, in proportion', () => {
  const four = many(4, 4).avg, two = many(4, 2).avg;
  assert.ok(four > two * 1.6 && four < two * 2.4, `${two} ${four}`);
});
