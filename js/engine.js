// The rules of Coin Trail. No screen code here, so the tests can run it with Node.
// The game is a generator. Each time it needs a player, it yields an item with an `ask`;
// the screen sends the answer back with flow.next(id). Items without an `ask` are news
// for the screen to show (a move, a payment, a card) and need no answer.
(function (root, factory) {
  const CT = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = CT;
  else root.CT = CT;
})(typeof self !== 'undefined' ? self : this, function () {

const SIZE = 32;
const JAIL = 8;      // the jail corner
const GO_JAIL = 24;  // the corner on the other side of the board, which sends you there

// The 32 spaces. Every space does something. Places come in pairs (8 pairs, 16 places).
// Four corners: Start (0), Jail (8), a rest stop (16) and the one that sends you to jail (24).
const P = (pair, cost, rent) => ({ type: 'place', pair, cost, rent });
// [cost of the first place, cost of the second, rent of the first, rent of the second]
const PAIR_DATA = [[2, 2, 1, 1], [2, 3, 1, 1], [3, 3, 1, 2], [3, 4, 1, 2], [4, 4, 2, 2], [5, 5, 2, 3], [5, 6, 3, 3], [6, 6, 3, 3]];
const pair = k => [P(k, PAIR_DATA[k][0], PAIR_DATA[k][2]), P(k, PAIR_DATA[k][1], PAIR_DATA[k][3])];
const BOARD = [
  { type: 'start' },                          //  0 pass or land: coins
  ...pair(0),                                 //  1, 2
  { type: 'card' },                           //  3
  ...pair(1),                                 //  4, 5
  { type: 'gift', n: 2 },                     //  6 free coins
  { type: 'toll', n: 2 },                     //  7 pay the bank
  { type: 'jail' },                           //  8 corner: in jail, or just visiting
  { type: 'card' },                           //  9
  ...pair(2),                                 // 10, 11
  { type: 'star' },                           // 12 a free gold star
  ...pair(3),                                 // 13, 14
  { type: 'card' },                           // 15
  { type: 'gift', n: 2 },                     // 16 corner: a rest stop
  ...pair(4),                                 // 17, 18
  { type: 'gift', n: 1 },                     // 19
  ...pair(5),                                 // 20, 21
  { type: 'toll', n: 1 },                     // 22
  { type: 'card' },                           // 23
  { type: 'gojail' },                         // 24 corner: go to jail
  { type: 'gift', n: 2 },                     // 25
  ...pair(6),                                 // 26, 27
  { type: 'card' },                           // 28
  ...pair(7),                                 // 29, 30
  { type: 'card' },                           // 31
];
const PAIRS = 8;

// Numbers that can be tuned. A game may pass `rules` to change any of them.
const DEFAULT_RULES = {
  startCoins: 20,
  seatBonus: 0,     // extra starting coins for each seat later in the turn order (the 2nd player gets 1 x this, the 3rd 2 x this...)
  laps: 5,          // how many times each player goes around
  dice: 2,          // how many dice are rolled
  passBonus: 3,     // coins for passing or landing on Start
  catchUp: 3,       // extra coins for the player with the fewest coins
  jailTries: 3,     // turns in jail with a try for doubles. After the last one, pay the fine.
  jailFine: 3,      // coins to pay when the last try fails
  doublesAgain: true, // rolling doubles gives you another roll
  doublesToJail: 3, // this many doubles in a row sends you to jail
  rollForOrder: true, // everyone rolls at the start. The highest roll goes first, and play follows the rolls.
  rentCap: 99,      // the most one visit can cost
  starCost: 0.5,    // a gold star costs this share of the place price, rounded up
  maxTurns: 900,    // a safety stop, never reached in normal play
};

// What a surprise card can do. Themes give every card a picture and short words,
// but the effects are the same in every theme.
const CARD_FX = ['gain', 'lose', 'gainAll', 'loseAll', 'move', 'start', 'star', 'jail',
  'starTax',      // pay n coins for each gold star you own
  'perPlace',     // get n coins for each place you own
  'goto',         // go forward to space n (passing Start pays)
  'nearestOwned', // go to the nearest place someone else owns, and pay double rent
  'back',         // go back n spaces (no Start coins)
  'jailFree',     // keep this card to get out of jail free
  'swap',         // swap spots with a player you pick
  'giveFewest',   // give n coins to the player with the fewest
  'takeMost',     // take n coins from the player with the most
  'skip',         // miss your next turn
  'again',        // roll again
  'freePlace'];   // go to the next free place ahead and get it for free

const starPrice = (space, rules) => Math.ceil(space.cost * rules.starCost);

function shuffle(list, rng) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

function create(opts, rng = Math.random) {
  const rules = { ...DEFAULT_RULES, ...(opts.rules || {}) };
  if (opts.laps) rules.laps = opts.laps;
  const theme = opts.theme;
  const n = opts.players.length;
  if (n < 2 || n > 4) throw new Error('Coin Trail is for 2 to 4 players');
  const first = opts.first || 0;
  const seat = Array.from({ length: n }, (_, k) => (first + k) % n); // the order, until the opening roll sets it
  const state = {
    n, rules, first,
    order: seat,       // who plays in what order: order[0] goes first
    players: opts.players.map((p, i) => ({ i, name: p.name, token: p.token, pos: 0, coins: rules.startCoins, laps: 0, turns: 0, inJail: false, tries: 0, jailCards: 0, skip: false, extra: false })),
    owner: Array(SIZE).fill(-1),
    star: Array(SIZE).fill(false),
    turn: first,       // whose turn it is
    turns: 0,          // turns taken in the whole game
    rolls: 0,          // rolls of the dice in the whole game (doubles give extra rolls)
    finalLap: false,   // true once the first player has started the last lap
    rollOffTotals: {}, // the opening roll for turn order: each player's latest total
    over: false, winners: [], scores: [],
  };
  let deck = [], deckAt = 0;
  const cards = theme.cards;
  const held = new Set(); // cards a player is keeping, such as a get-out-of-jail-free card
  const draw = () => {
    for (let tries = 0; tries < 2; tries++) {
      while (deckAt < deck.length) { const c = deck[deckAt++]; if (!held.has(c)) return c; }
      deck = shuffle(cards.map((_, i) => i), rng); deckAt = 0;
    }
    return deck.find(c => !held.has(c)) ?? deck[0]; // only if every card is held, which a real deck never is
  };

  const owns = (p, k) => state.owner[k] === p.i;
  const partner = k => BOARD.findIndex((s, j) => j !== k && s.type === 'place' && s.pair === BOARD[k].pair);
  const ownsBoth = (pi, k) => state.owner[k] === pi && state.owner[partner(k)] === pi;
  const rentFor = k => {
    const s = BOARD[k];
    return Math.min(rules.rentCap, s.rent * (ownsBoth(state.owner[k], k) ? 2 : 1) * (state.star[k] ? 2 : 1));
  };
  const placeValue = k => BOARD[k].cost + (state.star[k] ? starPrice(BOARD[k], rules) : 0);
  const score = p => p.coins + state.owner.reduce((s, o, k) => s + (o === p.i ? placeValue(k) : 0), 0);
  const mine = p => state.owner.map((o, k) => (o === p.i ? k : -1)).filter(k => k >= 0);
  const canStar = p => mine(p).filter(k => !state.star[k]);

  // A player pays what they can. Nobody goes out of the game.
  function pay(from, to, amount) {
    const paid = Math.max(0, Math.min(from.coins, amount));
    from.coins -= paid;
    if (to) to.coins += paid;
    return paid;
  }
  const fewest = p => {
    const coins = state.players.map(q => q.coins);
    const lo = Math.min(...coins), hi = Math.max(...coins);
    return lo < hi && p.coins === lo;
  };

  // Move a player forward. Passing or landing on Start pays a bonus.
  function* advance(p, steps, why) {
    const from = p.pos;
    const raw = from + steps;
    const crossed = Math.floor(raw / SIZE);
    p.pos = raw % SIZE;
    yield { ev: 'move', player: p.i, from, to: p.pos, steps, why, crossed };
    for (let c = 0; c < crossed; c++) {
      p.laps++;
      const extra = fewest(p) ? rules.catchUp : 0;
      p.coins += rules.passBonus + extra;
      yield { ev: 'pass', player: p.i, bonus: rules.passBonus, extra, laps: p.laps, wait: true };
      // The first player to start the last lap tells everyone the game is nearly over.
      if (!state.finalLap && p.laps >= rules.laps - 1) { state.finalLap = true; yield { ev: 'finalLap', player: p.i, laps: rules.laps }; }
    }
  }

  // A free gold star on one of the player's places. With no place to upgrade, a few coins instead.
  function* freeStar(p) {
    const open = canStar(p);
    if (!open.length) {
      p.coins += 2;
      yield { ev: 'starnone', player: p.i, n: 2, wait: true };
      return;
    }
    let k = open[0];
    if (open.length > 1) {
      const pick = yield { ev: 'pickstar', player: p.i, free: true, ask: { kind: 'pickstar', player: p.i,
        options: open.map(x => ({ id: String(x), space: x })) } };
      k = open.includes(Number(pick)) ? Number(pick) : open[0];
    }
    state.star[k] = true;
    yield { ev: 'star', player: p.i, space: k, free: true, wait: true };
  }

  // Straight to jail. No Start coins on the way.
  function* sendToJail(p, why) {
    const from = p.pos;
    p.pos = JAIL; p.inJail = true; p.tries = 0;
    yield { ev: 'jail', player: p.i, from, to: JAIL, why, tries: rules.jailTries, fine: rules.jailFine, wait: true };
  }

  function* land(p, depth = 0, opts = {}) {
    const k = p.pos, s = BOARD[k];
    yield { ev: 'land', player: p.i, space: k, type: s.type };
    switch (s.type) {
      case 'start':
        p.coins += 1;
        yield { ev: 'cheer', player: p.i, n: 1, wait: true };
        break;
      case 'jail':
        // Just visiting. A small snack from the guard.
        p.coins += 1;
        yield { ev: 'visit', player: p.i, n: 1, wait: true };
        break;
      case 'gojail':
        yield* sendToJail(p, 'corner');
        break;
      case 'gift':
        p.coins += s.n;
        yield { ev: 'gift', player: p.i, n: s.n, wait: true };
        break;
      case 'toll': {
        const paid = pay(p, null, s.n);
        yield { ev: 'toll', player: p.i, n: s.n, paid, wait: true };
        break;
      }
      case 'star':
        yield* freeStar(p);
        break;
      case 'card': {
        const ci = draw();
        const card = cards[ci];
        yield { ev: 'card', player: p.i, card: ci, wait: true };
        yield* applyCard(p, card, ci, depth);
        break;
      }
      case 'place': {
        const o = state.owner[k];
        if (o === -1) {
          if (p.coins < s.cost) {
            yield { ev: 'cantbuy', player: p.i, space: k, cost: s.cost, wait: true };
          } else {
            const a = yield { ev: 'buyask', player: p.i, space: k, cost: s.cost, ask: { kind: 'buy', player: p.i, space: k, cost: s.cost,
              options: [{ id: 'yes' }, { id: 'no' }] } };
            if (a === 'yes') {
              p.coins -= s.cost; state.owner[k] = p.i;
              yield { ev: 'buy', player: p.i, space: k, cost: s.cost, both: ownsBoth(p.i, k), wait: true };
            } else {
              yield { ev: 'pass-on', player: p.i, space: k };
            }
          }
        } else if (o === p.i) {
          const price = starPrice(s, rules);
          if (!state.star[k] && p.coins >= price) {
            const a = yield { ev: 'starask', player: p.i, space: k, cost: price, ask: { kind: 'star', player: p.i, space: k, cost: price,
              options: [{ id: 'yes' }, { id: 'no' }] } };
            if (a === 'yes') {
              p.coins -= price; state.star[k] = true;
              yield { ev: 'star', player: p.i, space: k, free: false, cost: price, wait: true };
            }
          } else {
            yield { ev: 'home', player: p.i, space: k, star: state.star[k], wait: true };
          }
        } else if (state.players[o].inJail) {
          // Nobody can collect rent while in jail.
          yield { ev: 'norent', player: p.i, to: o, space: k, wait: true };
        } else {
          const owner = state.players[o];
          const due = rentFor(k) * (opts.mult || 1);
          const paid = pay(p, owner, due);
          yield { ev: 'rent', player: p.i, to: o, space: k, due, paid, both: ownsBoth(o, k), star: state.star[k], mult: opts.mult || 1, wait: true };
        }
        break;
      }
    }
  }

  function* applyCard(p, card, ci, depth) {
    const others = state.players.filter(q => q !== p);
    switch (card.fx) {
      case 'gain':
        p.coins += card.n;
        yield { ev: 'gain', player: p.i, n: card.n, wait: true };
        break;
      case 'lose': {
        const paid = pay(p, null, card.n);
        yield { ev: 'lose', player: p.i, n: card.n, paid, wait: true };
        break;
      }
      case 'gainAll': {
        let got = 0;
        for (const q of others) got += pay(q, p, card.n);
        yield { ev: 'gainAll', player: p.i, n: card.n, got, wait: true };
        break;
      }
      case 'loseAll': {
        let gave = 0;
        for (const q of others) gave += pay(p, q, card.n);
        yield { ev: 'loseAll', player: p.i, n: card.n, gave, wait: true };
        break;
      }
      case 'move':
        yield* advance(p, card.n, 'card');
        if (depth < 2) yield* land(p, depth + 1);
        else { p.coins += 1; yield { ev: 'cheer', player: p.i, n: 1, wait: true }; }
        break;
      case 'start': {
        yield* advance(p, SIZE - p.pos, 'card');
        yield* land(p, depth + 1);
        break;
      }
      case 'star':
        yield* freeStar(p);
        break;
      case 'jail':
        yield* sendToJail(p, 'card');
        break;
      case 'starTax': {
        const stars = state.star.filter((x, k) => x && state.owner[k] === p.i).length;
        const due = card.n * stars, paid = pay(p, null, due);
        yield { ev: 'starTax', player: p.i, n: card.n, stars, due, paid, wait: true };
        break;
      }
      case 'perPlace': {
        const count = mine(p).length, got = card.n * count;
        p.coins += got;
        yield { ev: 'perPlace', player: p.i, n: card.n, count, got, wait: true };
        break;
      }
      case 'goto': {
        const steps = (card.n - p.pos + SIZE) % SIZE;
        if (steps) yield* advance(p, steps, 'card');
        if (depth < 2) yield* land(p, depth + 1);
        else { p.coins += 1; yield { ev: 'cheer', player: p.i, n: 1, wait: true }; }
        break;
      }
      case 'nearestOwned': {
        let target = -1;
        for (let d = 1; d < SIZE && target < 0; d++) {
          const k = (p.pos + d) % SIZE, o = state.owner[k];
          if (BOARD[k].type === 'place' && o >= 0 && o !== p.i && !state.players[o].inJail) target = k;
        }
        if (target < 0) { p.coins += 2; yield { ev: 'nobody', player: p.i, n: 2, why: 'owned', wait: true }; break; }
        yield* advance(p, (target - p.pos + SIZE) % SIZE, 'card');
        yield* land(p, depth + 1, { mult: 2 });
        break;
      }
      case 'back': {
        const from = p.pos;
        p.pos = (p.pos - card.n + SIZE) % SIZE;
        yield { ev: 'back', player: p.i, from, to: p.pos, steps: card.n };
        if (depth < 2) yield* land(p, depth + 1);
        else { p.coins += 1; yield { ev: 'cheer', player: p.i, n: 1, wait: true }; }
        break;
      }
      case 'jailFree':
        p.jailCards++; held.add(ci); p.jailCardIds = (p.jailCardIds || []).concat(ci);
        yield { ev: 'keepcard', player: p.i, wait: true };
        break;
      case 'swap': {
        const open = others.filter(q => !q.inJail);
        if (!open.length) { p.coins += 1; yield { ev: 'nobody', player: p.i, n: 1, why: 'swap', wait: true }; break; }
        let who = open[0];
        if (open.length > 1) {
          const pick = yield { ev: 'pickplayer', player: p.i, ask: { kind: 'pickplayer', player: p.i, options: open.map(q => ({ id: String(q.i), player: q.i })) } };
          who = open.find(q => String(q.i) === String(pick)) || open[0]; // an unknown answer picks the first player
        }
        const a = p.pos, b = who.pos;
        p.pos = b; who.pos = a;
        yield { ev: 'swap', player: p.i, with: who.i, from: a, to: b, wait: true };
        yield* land(p, depth + 1);
        break;
      }
      case 'giveFewest': {
        const poorest = others.reduce((m, q) => (q.coins < m.coins ? q : m), others[0]);
        if (p.coins <= poorest.coins) { p.coins += 1; yield { ev: 'giveFewest', player: p.i, none: true, n: 1, wait: true }; break; }
        const paid = pay(p, poorest, card.n);
        yield { ev: 'giveFewest', player: p.i, to: poorest.i, n: card.n, paid, wait: true };
        break;
      }
      case 'takeMost': {
        const richest = others.reduce((m, q) => (q.coins > m.coins ? q : m), others[0]);
        if (p.coins >= richest.coins) { yield { ev: 'takeMost', player: p.i, none: true, n: card.n, wait: true }; break; }
        const got = pay(richest, p, card.n);
        yield { ev: 'takeMost', player: p.i, from: richest.i, n: card.n, got, wait: true };
        break;
      }
      case 'skip':
        p.skip = true;
        yield { ev: 'skipNext', player: p.i, wait: true };
        break;
      case 'again':
        p.extra = true;
        yield { ev: 'rollAgain', player: p.i, wait: true };
        break;
      case 'freePlace': {
        let target = -1;
        for (let d = 1; d < SIZE && target < 0; d++) {
          const k = (p.pos + d) % SIZE;
          if (BOARD[k].type === 'place' && state.owner[k] === -1) target = k;
        }
        if (target < 0) { p.coins += 2; yield { ev: 'nobody', player: p.i, n: 2, why: 'free', wait: true }; break; }
        yield* advance(p, (target - p.pos + SIZE) % SIZE, 'card');
        state.owner[target] = p.i;
        yield { ev: 'freePlace', player: p.i, space: target, both: ownsBoth(p.i, target), wait: true };
        break;
      }
    }
  }

  function finish() {
    state.over = true;
    state.scores = state.players.map(p => ({
      player: p.i, coins: p.coins,
      places: mine(p).map(k => ({ space: k, cost: BOARD[k].cost, star: state.star[k], value: placeValue(k) })),
      total: score(p),
    }));
    const best = Math.max(...state.scores.map(s => s.total));
    state.winners = state.scores.filter(s => s.total === best).map(s => s.player);
  }

  // The player who plays after player i.
  const nextOf = i => state.order[(state.order.indexOf(i) + 1) % n];

  // Everyone rolls the dice. The highest total goes first, and play follows the totals, highest to lowest.
  // Players who tie roll again, only against each other, until the tie is gone.
  function* rankByRolling(group, round = 0) {
    if (group.length < 2) return group;
    const total = {};
    for (const i of group) {
      yield { ev: 'orderTurn', player: i, round, ask: { kind: 'roll', player: i, options: [{ id: 'roll' }] } };
      const dice = Array.from({ length: rules.dice }, () => 1 + Math.floor(rng() * 6));
      total[i] = dice.reduce((x, y) => x + y, 0);
      yield { ev: 'orderRoll', player: i, dice, n: total[i], round };
    }
    const sorted = group.slice().sort((x, y) => total[y] - total[x]);
    const out = [];
    for (let k = 0; k < sorted.length;) {
      let j = k;
      while (j < sorted.length && total[sorted[j]] === total[sorted[k]]) j++;
      const tied = sorted.slice(k, j);
      if (tied.length === 1 || round >= 20) out.push(...tied); // round 20 is a safety stop, never reached in play
      else {
        yield { ev: 'orderTie', players: tied, n: total[tied[0]], round, wait: true };
        out.push(...(yield* rankByRolling(tied, round + 1)));
      }
      k = j;
    }
    group.forEach(i => { if (state.rollOffTotals[i] === undefined) state.rollOffTotals[i] = total[i]; }); // the first round's totals are the ones shown
    return out;
  }

  function* run() {
    if (rules.rollForOrder) {
      // The opening roll. The order that comes out of it is the turn order for the whole game.
      state.order = yield* rankByRolling(state.players.map(p => p.i));
      state.first = state.order[0]; state.turn = state.order[0];
      yield { ev: 'orderDone', order: state.order.slice(), totals: { ...state.rollOffTotals }, wait: true };
    }
    // Later players can start with a few extra coins, to even out the first player's head start.
    if (rules.seatBonus) state.order.forEach((i, k) => { state.players[i].coins += rules.seatBonus * k; });
    const lastSeat = state.order[n - 1];
    // With a one lap game, the last lap is the first one.
    if (rules.laps <= 1) { state.finalLap = true; yield { ev: 'finalLap', player: state.order[0], laps: rules.laps, atStart: true }; }
    while (!state.over) {
      const p = state.players[state.turn];
      let streak = 0; // doubles in a row this turn
      let bonus = false; // an extra roll from a card
      if (p.skip) {
        // A card said to miss this turn.
        p.skip = false;
        yield { ev: 'skipped', player: p.i, wait: true };
        p.turns++; state.turns++;
        const doneNow = state.players.every(q => q.laps >= rules.laps);
        if ((p.i === lastSeat && doneNow) || state.turns >= rules.maxTurns) { finish(); break; }
        state.turn = nextOf(state.turn);
        continue;
      }
      if (p.inJail && p.jailCards > 0) {
        // A get-out-of-jail-free card: use it now, or keep it and try for doubles.
        const use = yield { ev: 'jailcardask', player: p.i, ask: { kind: 'jailcard', player: p.i, options: [{ id: 'use' }, { id: 'keep' }] } };
        if (use === 'use') {
          const ci = p.jailCardIds.pop();
          p.jailCards--; held.delete(ci);
          p.inJail = false; p.tries = 0;
          yield { ev: 'free', player: p.i, how: 'card', wait: true };
        }
      }
      for (;;) {
        yield { ev: 'turn', player: p.i, again: streak > 0 || bonus, streak, bonus, ask: { kind: 'roll', player: p.i, options: [{ id: 'roll' }] } };
        const dice = Array.from({ length: rules.dice }, () => 1 + Math.floor(rng() * 6));
        const roll = dice.reduce((x, y) => x + y, 0);
        const doubles = dice.length === 2 && dice[0] === dice[1];
        state.rolls++;
        if (p.inJail) {
          // A try to get out: roll doubles. Three tries, one on each of your turns, then pay the fine.
          p.tries++;
          yield { ev: 'roll', player: p.i, dice, n: roll, doubles, jail: true, tries: p.tries };
          if (doubles) {
            p.inJail = false; p.tries = 0;
            yield { ev: 'free', player: p.i, how: 'doubles', wait: true };
          } else if (p.tries >= rules.jailTries) {
            const paid = pay(p, null, rules.jailFine);
            p.inJail = false; p.tries = 0;
            yield { ev: 'free', player: p.i, how: 'fine', fine: rules.jailFine, paid, wait: true };
          } else {
            yield { ev: 'stay', player: p.i, tries: p.tries, left: rules.jailTries - p.tries, wait: true };
          }
          break; // getting out of jail never gives another roll
        }
        streak = doubles ? streak + 1 : 0;
        if (doubles && rules.doublesAgain && streak >= rules.doublesToJail) {
          // Too many doubles in a row: straight to jail, without moving.
          yield { ev: 'roll', player: p.i, dice, n: roll, doubles, jail: false, tooMany: true, streak };
          yield* sendToJail(p, 'doubles');
          break;
        }
        yield { ev: 'roll', player: p.i, dice, n: roll, doubles, jail: false, streak };
        yield* advance(p, roll, 'roll');
        yield* land(p);
        // Doubles: roll again, unless the turn took you to jail.
        const again = (doubles && rules.doublesAgain) || p.extra;
        if (p.extra) bonus = true;
        p.extra = false;
        if (!again || p.inJail) break;
      }
      p.turns++; state.turns++;
      // The game ends at the end of a round, so everyone has had the same number of turns.
      const done = state.players.every(q => q.laps >= rules.laps);
      if ((p.i === lastSeat && done) || state.turns >= rules.maxTurns) { finish(); break; }
      state.turn = nextOf(state.turn);
    }
    yield { ev: 'end', scores: state.scores, winners: state.winners };
  }

  return { state, flow: run(), rules, theme, rentFor, placeValue, starPrice: k => starPrice(BOARD[k], rules), ownsBoth, partner, score };
}

return { SIZE, JAIL, GO_JAIL, BOARD, PAIRS, PAIR_DATA, DEFAULT_RULES, CARD_FX, create, starPrice };
});
