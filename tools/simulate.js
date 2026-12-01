// How long and how fair is the game? Plays many games and prints averages.
//   node tools/simulate.js [games]        (default 5000 per row)
// This is not pass or fail. Read the numbers, then change DEFAULT_RULES in js/engine.js.
const { CT, play } = require('../tests/rules/helpers');
const GAMES = Number(process.argv[2]) || 5000;
const SECONDS_PER_TURN = 13; // a guess for a family: roll, look, talk, choose, move

const pct = x => (100 * x).toFixed(1) + '%';
const one = x => x.toFixed(1);

function row(n, style, laps) {
  let turns = 0, rolls = 0, tripleDoubles = 0, doublesRolls = 0, wins = Array(n).fill(0), ties = 0, rich = 0, poor = 0, broke = 0, cantPay = 0, payments = 0;
  let early = 0, earlyN = 0, margin = 0, bought = 0, stars = 0, spread = 0, noPlace = 0;
  let jails = 0, byDoubles = 0, byFine = 0, noRent = 0;
  const lens = [];
  for (let g = 0; g < GAMES; g++) {
    let leader = null, snap = null;
    const game = play({
      n, seed: g + 1, laps, style, theme: ['zoo', 'candy', 'park', 'space'][g % 4],
      watch: (item, gm) => {
        if (item.ev === 'rent') { payments++; if (item.paid < item.due) cantPay++; }
        if (item.ev === 'buy') bought++;
        if (item.ev === 'jail') { jails++; if (item.why === 'doubles') tripleDoubles++; }
        if (item.ev === 'roll' && item.doubles && !item.jail) doublesRolls++;
        if (item.ev === 'free') { if (item.how === 'doubles') byDoubles++; else byFine++; }
        if (item.ev === 'norent') noRent++;
        if (item.ev === 'star') stars++;
        // Who leads when half of the turns are done?
        if (!snap && gm.state.players.every(p => p.laps >= Math.ceil((laps || 4) / 2))) {
          const sc = gm.state.players.map(p => gm.score(p));
          const best = Math.max(...sc);
          snap = sc.indexOf(best);
          if (sc.filter(x => x === best).length > 1) snap = -1;
        }
      },
    });
    const S = game.state;
    turns += S.turns; rolls += S.rolls; lens.push(S.rolls);
    if (S.winners.length > 1) ties++; else { wins[S.winners[0]]++; if (snap === S.winners[0]) { early++; } }
    if (snap !== null && snap >= 0) earlyN++;
    const totals = S.scores.map(s => s.total).sort((a, b) => b - a);
    margin += totals[0] - totals[1]; spread += totals[0] - totals[n - 1];
    for (const p of S.players) { if (p.coins === 0) broke++; }
    if (S.scores.some(s => s.places.length === 0)) noPlace++;
  }
  const avgTurns = turns / GAMES, avgRolls = rolls / GAMES;
  const seatsFirst = wins.map(w => w / GAMES);
  // Seats are numbered from the first player in turn order (seed % n makes the real first player vary,
  // so index here is the player number, and the starting seat is even across games).
  return {
    players: n, style, laps: laps || 4,
    turns: one(avgTurns), rolls: one(avgRolls), minutes: one(avgRolls * SECONDS_PER_TURN / 60),
    'min-max rolls': `${Math.min(...lens)}-${Math.max(...lens)}`,
    'wins by player': seatsFirst.map(pct).join(' '),
    ties: pct(ties / GAMES),
    'half-way leader wins': pct(early / Math.max(1, earlyN)),
    'avg win margin': one(margin / GAMES),
    'rent short': pct(cantPay / Math.max(1, payments)),
    'ended on 0 coins': pct(broke / (GAMES * n)),
    'someone owns nothing': pct(noPlace / GAMES),
    'places bought/game': one(bought / GAMES),
    'stars/game': one(stars / GAMES),
    'trips to jail/game': one(jails / GAMES),
    'jail by 3 doubles/game': one(tripleDoubles / GAMES),
    'doubles rolled/game': one(doublesRolls / GAMES),
    'out by doubles': pct(byDoubles / Math.max(1, byDoubles + byFine)),
    'rent skipped (owner in jail)/game': one(noRent / GAMES),
  };
}

const rows = [];
for (const n of [2, 3, 4]) for (const style of ['greedy', 'careful', 'random']) rows.push(row(n, style));
console.log(`${GAMES} games per row (turn time guess: ${SECONDS_PER_TURN} seconds)\n`);
console.table(rows);
