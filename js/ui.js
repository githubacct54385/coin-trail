// Screens, board, die, keys and the end of the game. The rules are in engine.js.
(() => {
'use strict';
const THEMES = window.CT_THEMES;
const THEME_ORDER = ['zoo', 'candy', 'park', 'space'];
const COLORS = ['#e63946', '#1d6fd8', '#23995a', '#f08a00'];
const COLOR_NAMES = ['Red', 'Blue', 'Green', 'Orange'];
const FAST = !!window.CT_FAST;               // tests: skip the waiting and the animation
const AUTO = typeof window.CT_AUTO === 'number' ? window.CT_AUTO : null; // tests: how long a message waits
const SIZE = CT.SIZE, BOARD = CT.BOARD;
if (FAST) document.body.classList.add('fast');

const $ = s => document.querySelector(s);
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v == null) continue;
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'html') e.innerHTML = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) e.append(kid.nodeType ? kid : document.createTextNode(kid));
  return e;
}
const coins = n => `${n} coin${n === 1 ? '' : 's'}`;

// ---------- settings (kept only while the page is open) ----------
const cfg = {
  theme: 'zoo', count: 2, laps: 5, pace: 'quick', autoRead: false,
  players: [0, 1, 2, 3].map(i => ({ name: 'Player ' + (i + 1), token: i })),
};
const theme = () => THEMES[cfg.theme];
let game = null, runId = 0, paused = false;
let shown = { pos: [], coins: [] };
let input = null;       // what the keyboard is answering right now
let spoken = '';        // what Read aloud will say
let mode = 'setup';     // for tests: setup, ask, ok, busy, end
let lastCard = null;
let orderShown = false; // true once the opening roll has set the turn order
let rolling = null;     // who is rolling in the opening roll
const ORDINAL = ['1st', '2nd', '3rd', '4th'];

const sleepRaw = ms => new Promise(r => setTimeout(r, ms));
async function sleep(ms) {
  if (FAST) return;
  await sleepRaw(ms);
  while (paused) await sleepRaw(100);
}

// ---------- theme colors ----------
function applyTheme(id) {
  const t = THEMES[id], r = document.documentElement.style;
  r.setProperty('--bg', t.colors.bg); r.setProperty('--panel', t.colors.panel);
  r.setProperty('--ink', t.colors.ink); r.setProperty('--accent', t.colors.accent); r.setProperty('--line', t.colors.line);
  document.body.dataset.theme = id;
  Sound.setTheme(t);
}

// ---------- setup screen ----------
function radio(label, items, value, onPick, key) {
  const box = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': label });
  items.forEach((it, i) => {
    const on = it.value === value;
    const b = h('button', {
      type: 'button', role: 'radio', 'aria-checked': on ? 'true' : 'false', tabindex: on ? '0' : '-1',
      class: 'segbtn' + (on ? ' on' : ''), 'data-k': key + '-' + it.value, title: it.title || '',
      onclick: () => onPick(it.value),
      onkeydown: e => {
        const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        if (!d) return;
        e.preventDefault();
        onPick(items[(i + d + items.length) % items.length].value, key + '-' + items[(i + d + items.length) % items.length].value);
      },
    }, it.icon ? h('span', { class: 'ico' }, it.icon) : null, h('span', null, it.text));
    box.append(b);
  });
  return box;
}

function renderSetup(focusKey) {
  mode = 'setup';
  const root = $('#setup');
  root.hidden = false; $('#game').hidden = true; $('#end').hidden = true;
  applyTheme(cfg.theme);
  const t = theme();
  root.replaceChildren();
  const redo = k => () => renderSetup(k);
  const pick = (setter, k) => (v, focus) => { setter(v); renderSetup(focus || k + '-' + v); };

  root.append(
    h('header', null,
      h('h1', null, h('span', { class: 'big' }, t.emoji), ' Coin Trail'),
      h('p', { class: 'tag' }, 'Buy places. Get rent. Be the richest!')),
    h('section', null, h('h2', null, '1. Pick a place'),
      radio('Theme', THEME_ORDER.map(id => ({ value: id, icon: THEMES[id].emoji, text: THEMES[id].name })), cfg.theme, pick(v => { cfg.theme = v; }, 'theme'), 'theme'),
      h('p', { class: 'sub' }, t.tagline)),
    h('section', null, h('h2', null, '2. Who plays?'),
      radio('Number of players', [2, 3, 4].map(n => ({ value: n, text: n + ' players' })), cfg.count, pick(v => { cfg.count = v; }, 'count'), 'count'),
      h('div', { id: 'prow' }, ...[...Array(cfg.count).keys()].map(i => playerRow(i, t)))),
    h('section', null, h('h2', null, '3. Game'),
      h('div', { class: 'opts' },
        h('label', null, 'Laps around the board ',
          h('span', { class: 'stepper' },
            h('button', { type: 'button', 'aria-label': 'Fewer laps', 'data-k': 'lapsdown', onclick: () => { cfg.laps = Math.max(1, cfg.laps - 1); renderSetup('lapsdown'); } }, '−'),
            h('output', { id: 'laps', 'aria-live': 'polite' }, String(cfg.laps)),
            h('button', { type: 'button', 'aria-label': 'More laps', 'data-k': 'lapsup', onclick: () => { cfg.laps = Math.min(12, cfg.laps + 1); renderSetup('lapsup'); } }, '+'))),
        h('p', { class: 'note', id: 'orderNote' }, '🎲 Everyone rolls the dice to see who goes first. The highest roll goes first.'),
        h('div', { class: 'row' }, h('span', null, 'Turns:'),
          radio('Turn speed', [{ value: 'quick', text: 'Quick', title: 'Messages close by themselves' }, { value: 'calm', text: 'Calm', title: 'Every message waits for OK' }], cfg.pace, pick(v => { cfg.pace = v; }, 'pace'), 'pace')),
        h('label', { class: 'check' }, h('input', { type: 'checkbox', id: 'autoread', 'data-k': 'autoread', checked: cfg.autoRead, disabled: !Sound.canSpeak, onchange: e => { cfg.autoRead = e.target.checked; } }), ' Read every message aloud'),
        h('div', { class: 'row' }, soundButtons()))),
    h('footer', null,
      h('button', { type: 'button', class: 'primary', id: 'start', 'data-k': 'start', onclick: () => startGame(true) }, "Let's go! ", h('kbd', null, 'Enter')),
      h('button', { type: 'button', id: 'how', 'data-k': 'how', onclick: () => openMenu('how') }, '❓ How to play'),
      h('p', { id: 'err', role: 'alert' })));
  if (focusKey) { const f = root.querySelector(`[data-k="${focusKey}"]`); if (f) f.focus(); }
}

function soundButtons() {
  const m = h('button', { type: 'button', id: 'mute0', 'data-k': 'mute0', onclick: () => { Sound.unlock(); Sound.setMuted(!Sound.muted); } });
  const mu = h('button', { type: 'button', id: 'music0', 'data-k': 'music0', onclick: () => { Sound.unlock(); Sound.setMusic(!Sound.musicOn); } });
  const paint = () => {
    m.textContent = Sound.muted ? '🔇 Sound is off' : '🔊 Sound is on';
    mu.textContent = Sound.musicOn ? '🎵 Music is on' : '🎵 Music is off';
  };
  paint(); Sound.onChange(paint);
  return [m, mu];
}

function playerRow(i, t) {
  const used = cfg.players.slice(0, cfg.count).map(p => p.token);
  const me = cfg.players[i];
  return h('div', { class: 'prow', style: `--pc:${COLORS[i]}` },
    h('span', { class: 'dot', title: COLOR_NAMES[i] }, COLOR_NAMES[i]),
    h('input', {
      type: 'text', value: me.name, maxlength: 12, 'aria-label': `Name for player ${i + 1}`, 'data-k': 'name' + i,
      oninput: e => { me.name = e.target.value; },
    }),
    h('div', { class: 'toks', role: 'radiogroup', 'aria-label': `Token for player ${i + 1}` },
      t.tokens.map((tk, k) => {
        const taken = used.includes(k) && me.token !== k;
        return h('button', {
          type: 'button', role: 'radio', class: 'tokbtn' + (me.token === k ? ' on' : ''), 'aria-checked': me.token === k ? 'true' : 'false',
          'aria-label': tk.name + (taken ? ' (taken)' : ''), title: tk.name, disabled: taken, 'data-k': `tok${i}-${k}`,
          onclick: () => { me.token = k; renderSetup(`tok${i}-${k}`); },
        }, tk.emoji);
      })));
}

// Make sure every player has a different token that fits the theme.
function fixTokens() {
  const used = new Set();
  for (let i = 0; i < cfg.count; i++) {
    let k = cfg.players[i].token;
    if (used.has(k) || k >= 6) { k = [0, 1, 2, 3, 4, 5].find(x => !used.has(x)); cfg.players[i].token = k; }
    used.add(k);
  }
}

// ---------- the game screen ----------
// A ring of 32 spaces on a 9 x 9 grid. The corners are 0 (Start), 8 (jail), 16 (rest) and 24 (go to jail).
function cellPos(k) {
  if (k <= 8) return [k, 0];
  if (k <= 15) return [8, k - 8];
  if (k <= 24) return [24 - k, 8];
  return [0, 32 - k];
}
const SLOTS = [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]];
function slot(k, i) {
  const [c, r] = cellPos(k);
  return [((c + 0.5 + SLOTS[i][0]) / 9) * 100, ((r + 0.5 + SLOTS[i][1]) / 9) * 100];
}

function buildBoard() {
  const t = theme(), b = $('#board');
  b.replaceChildren();
  BOARD.forEach((s, k) => {
    const [c, r] = cellPos(k), sp = t.spaces[k];
    let sub = '';
    if (s.type === 'place') sub = `🪙${s.cost}`;
    else if (s.type === 'gift') sub = `+${s.n} 🪙`;
    else if (s.type === 'toll') sub = `−${s.n} 🪙`;
    else if (s.type === 'star') sub = 'Free ⭐';
    else if (s.type === 'start') sub = 'START';
    else if (s.type === 'jail') sub = 'JAIL';
    else if (s.type === 'gojail') sub = 'To jail!';
    else if (s.type === 'card') sub = '?';
    b.append(h('div', {
      class: `cell ${s.type}`, id: 'cell' + k, 'data-i': k, style: `grid-column:${c + 1};grid-row:${r + 1};` + (s.type === 'place' ? `--pair:${t.pairColors[s.pair]}` : ''),
    }, s.type === 'place' ? h('i', { class: 'strip' }) : null,
      h('span', { class: 'cemo' }, sp.emoji), h('span', { class: 'cname' }, sp.name), h('span', { class: 'csub' }, sub),
      h('b', { class: 'cstar', hidden: true }, '⭐'), h('b', { class: 'cown', hidden: true })));
  });
  game.state.players.forEach(p => {
    const [x, y] = slot(0, p.i);
    b.append(h('div', { class: 'tok', id: 'tok' + p.i, style: `left:${x}%;top:${y}%;--pc:${COLORS[p.i]}`, title: p.name }, t.tokens[p.token].emoji));
  });
}

function paintCells() {
  const st = game.state, t = theme();
  st.players.forEach(p => { const tk = $('#tok' + p.i); if (tk) tk.classList.toggle('jailed', p.inJail); });
  BOARD.forEach((s, k) => {
    if (s.type !== 'place') return;
    const c = $('#cell' + k), o = st.owner[k];
    c.style.setProperty('--oc', o >= 0 ? COLORS[o] : 'transparent');
    c.classList.toggle('owned', o >= 0);
    const ob = c.querySelector('.cown');
    ob.hidden = o < 0; ob.textContent = o >= 0 ? t.tokens[st.players[o].token].emoji : '';
    c.querySelector('.cstar').hidden = !st.star[k];
    c.classList.toggle('both', o >= 0 && game.ownsBoth(o, k));
    c.querySelector('.csub').textContent = o >= 0 ? `Rent ${game.rentFor(k)}` : `🪙${s.cost}`;
  });
}

function renderPlayers(flash) {
  const st = game.state, t = theme(), box = $('#players');
  if (!box.children.length) {
    st.players.forEach(p => box.append(h('div', { class: 'pcard', id: 'pc' + p.i, style: `--pc:${COLORS[p.i]}` },
      h('div', { class: 'ptop' }, h('span', { class: 'pnum' }), h('span', { class: 'ptok' }, t.tokens[p.token].emoji), h('span', { class: 'pname' }, p.name), h('span', { class: 'pturn' }, '◀ Turn')),
      h('div', { class: 'proll' }),
      h('div', { class: 'pcoins' }, h('span', { class: 'coin' }, '🪙'), h('b', { class: 'cnum' }, '0')),
      h('div', { class: 'pjail' }),
      h('div', { class: 'pplaces' }))));
  }
  // Once the order is known, the cards are in turn order, each with its place: 1st, 2nd...
  const orderKey = orderShown ? st.order.join() : '';
  if (box.dataset.order !== orderKey) {
    box.dataset.order = orderKey;
    (orderShown ? st.order : st.players.map(p => p.i)).forEach((i, k) => {
      const c = $('#pc' + i); box.append(c);
      c.querySelector('.pnum').textContent = orderShown ? ORDINAL[k] : '';
    });
  }
  st.players.forEach(p => {
    const c = $('#pc' + p.i);
    c.classList.toggle('turn', (orderShown ? st.turn : rolling) === p.i && !st.over);
    const num = c.querySelector('.cnum');
    if (shown.coins[p.i] !== p.coins) {
      const d = p.coins - (shown.coins[p.i] ?? p.coins);
      num.textContent = p.coins; shown.coins[p.i] = p.coins;
      if (d && flash) {
        const f = h('span', { class: 'float ' + (d > 0 ? 'up' : 'down') }, (d > 0 ? '+' : '−') + Math.abs(d));
        c.append(f); setTimeout(() => f.remove(), 1400);
      }
    }
    const pj = c.querySelector('.pjail');
    pj.textContent = p.inJail ? `🔒 In jail: ${p.tries} of ${game.rules.jailTries} tries` : '';
    c.classList.toggle('jailed', p.inJail);
    const pl = c.querySelector('.pplaces');
    pl.replaceChildren(...st.owner.map((o, k) => o === p.i
      ? h('span', { class: 'chip' + (game.ownsBoth(p.i, k) ? ' both' : ''), title: t.spaces[k].name + (st.star[k] ? ' ⭐' : '') }, t.spaces[k].emoji, st.star[k] ? h('sup', null, '⭐') : null)
      : null).filter(Boolean));
  });
  const lowest = Math.min(...st.players.map(p => p.laps));
  $('#lapline').textContent = `Lap ${Math.min(game.rules.laps, lowest + 1)} of ${game.rules.laps} · Turn ${st.turns + 1}` + (st.finalLap ? ' · 🏁 Final lap!' : '');
  $('#lapline').classList.toggle('final', st.finalLap);
}

function news(text) {
  const n = $('#news');
  n.prepend(h('p', null, text));
  while (n.children.length > 5) n.lastChild.remove();
}

// ---------- the message and the buttons in the middle ----------
function plain(text) {
  return text.replace(/🪙\s?(\d+)/g, (m, n) => coins(Number(n))).replace(/[\p{Extended_Pictographic}️‍]/gu, '').replace(/\s+/g, ' ').trim();
}
function show({ emoji = '', title = '', line = '', note = '' }, buttons = []) {
  $('#memo').textContent = emoji; $('#mtitle').textContent = title; $('#mline').textContent = line; $('#mnote').textContent = note;
  $('#msg').classList.remove('pop'); void $('#msg').offsetWidth; $('#msg').classList.add('pop');
  spoken = plain([title, line, note].filter(Boolean).join('. ') + (buttons.length ? '. ' + buttons.map(b => b.say || plain(b.label)).join('. Or. ') : '') + '.');
  if (cfg.autoRead) Sound.speak(spoken);
}
function setChoices(buttons, selected = 0) {
  const box = $('#choices');
  box.replaceChildren(...buttons.map((b, i) => h('button', {
    type: 'button', class: 'choice' + (i === selected ? ' sel' : '') + (b.big ? ' big' : ''), 'data-id': b.id, disabled: b.disabled,
    onclick: () => choose(i),
  }, h('kbd', null, String(i + 1)), h('span', { class: 'cl' }, b.label), b.sub ? h('small', null, b.sub) : null)));
}
function choose(i) {
  if (!input || input.type !== 'ask') return;
  const b = input.buttons[i];
  if (!b || b.disabled) return;
  const done = input.resolve; input = null;
  Sound.sfx('click'); Sound.unlock();
  $('#choices').replaceChildren(); mode = 'busy';
  done(b.id);
}
function select(d) {
  if (!input || input.type !== 'ask') return;
  const n = input.buttons.length; input.sel = (input.sel + d + n) % n;
  [...$('#choices').children].forEach((c, i) => c.classList.toggle('sel', i === input.sel));
}

function ask(buttons, hint) {
  return new Promise(resolve => {
    input = { type: 'ask', buttons, sel: 0, resolve };
    setChoices(buttons, 0); mode = 'ask';
    $('#hint').textContent = hint;
    const f = $('#choices .choice'); if (f) f.focus({ preventScroll: true });
  });
}
function okWait(textLen) {
  return new Promise(resolve => {
    let done = false, timer = null;
    const go = () => { if (done) return; done = true; clearTimeout(timer); input = null; $('#choices').replaceChildren(); mode = 'busy'; resolve(); };
    input = { type: 'ok', go };
    setChoices([{ id: 'ok', label: 'OK ✓' }], 0);
    $('#choices .choice').onclick = () => { Sound.unlock(); go(); };
    mode = 'ok';
    $('#hint').textContent = 'Press Space or Enter';
    const auto = AUTO != null ? AUTO : cfg.pace === 'quick' ? 2200 + textLen * 35 : null;
    if (auto != null) {
      const tick = () => {
        if (done) return;
        if (paused || Sound.speaking()) { timer = setTimeout(tick, 250); return; }
        go();
      };
      timer = setTimeout(tick, auto);
    }
    const f = $('#choices .choice'); if (f) f.focus({ preventScroll: true });
  });
}

// ---------- the dice ----------
// Two six-sided dice, each made of six CSS faces. They tumble, land on their numbers, and show them.
const CONFETTI = ['#ff6b6b', '#ffb84d', '#ffe14d', '#6fd08c', '#59b6ff', '#b58cff'];
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
// Which turn brings each face to the front. Opposite faces add up to 7.
const FACE = { 1: [0, 0], 6: [0, 180], 3: [0, -90], 4: [0, 90], 2: [-90, 0], 5: [90, 0] };
const FACE_AT = { 1: 'rotateY(0deg) translateZ(var(--h))', 6: 'rotateY(180deg) translateZ(var(--h))', 3: 'rotateY(90deg) translateZ(var(--h))',
  4: 'rotateY(-90deg) translateZ(var(--h))', 2: 'rotateX(90deg) translateZ(var(--h))', 5: 'rotateX(-90deg) translateZ(var(--h))' };
let dieAngles = [];
function buildDice() {
  const wrap = $('#diewrap');
  wrap.replaceChildren();
  dieAngles = [];
  for (let d = 0; d < 2; d++) {
    const die = h('div', { class: 'die', id: 'die' + (d + 1) });
    for (let n = 1; n <= 6; n++) {
      const face = h('div', { class: 'face f' + n, style: `transform:${FACE_AT[n]}` });
      for (let i = 0; i < 9; i++) face.append(h('i', { class: PIPS[n].includes(i) ? 'pip' : 'gap' }));
      die.append(face);
    }
    dieAngles.push([-22 + d * 10, 28 - d * 40]); // a resting tilt, so the sides can be seen
    die.style.transition = 'none';
    die.style.transform = `rotateX(${dieAngles[d][0]}deg) rotateY(${dieAngles[d][1]}deg)`;
    wrap.append(h('div', { class: 'dslot' }, h('div', { class: 'shadow' }), h('div', { class: 'dhop', style: `animation-delay:${d * 90}ms` }, die)));
  }
  wrap.dataset.value = '';
}
async function rollTo(values) {
  const wrap = $('#diewrap');
  const ms = FAST ? 0 : 1300;
  values.forEach((n, d) => {
    const die = $('#die' + (d + 1)), [fx, fy] = FACE[n];
    // Whole extra turns make it tumble. It ends square to the front so the number is easy to read.
    const sx = 360 * (2 + Math.floor(Math.random() * 2)), sy = 360 * (2 + Math.floor(Math.random() * 2));
    dieAngles[d] = [Math.ceil(dieAngles[d][0] / 360) * 360 + sx + fx, Math.ceil(dieAngles[d][1] / 360) * 360 + sy + fy];
    die.style.transition = FAST ? 'none' : `transform ${ms + d * 150}ms cubic-bezier(.2,.75,.25,1)`;
    die.style.transform = `rotateX(${dieAngles[d][0]}deg) rotateY(${dieAngles[d][1]}deg)`;
  });
  wrap.classList.remove('rolling', 'landed'); void wrap.offsetWidth;
  if (!FAST) wrap.classList.add('rolling');
  Sound.sfx('roll');
  await sleep(ms + 300);
  wrap.classList.remove('rolling');
  wrap.dataset.value = values.join(',');
  if (!FAST) { void wrap.offsetWidth; wrap.classList.add('landed'); Sound.sfx('land'); }
}

// ---------- describing what happened ----------
function describe(it) {
  const st = game.state, t = theme(), P = i => st.players[i].name, S = k => t.spaces[k];
  const me = it.player != null ? P(it.player) : '';
  switch (it.ev) {
    case 'pass': return { emoji: '🏁', title: `${me} passes ${S(0).name}!`, line: `Get ${coins(it.bonus)}.`, note: it.extra ? `Bonus! ${coins(it.extra)} more for the fewest coins.` : '', sfx: 'fanfare' };
    case 'cheer': return { emoji: S(0).emoji, title: `${me} is at ${S(0).name}!`, line: `Get ${coins(it.n)}.`, sfx: 'fanfare' };
    case 'gift': return { emoji: S(st.players[it.player].pos).emoji, title: S(st.players[it.player].pos).name + '!', line: `${me} gets ${coins(it.n)}.`, sfx: 'shower' };
    case 'toll': return { emoji: S(st.players[it.player].pos).emoji, title: S(st.players[it.player].pos).name + '!', line: `${me} pays ${coins(it.paid)}.`, note: it.paid < it.n ? 'Not enough coins. Pay what you have.' : '', sfx: 'wah' };
    case 'cantbuy': return { emoji: '😬', title: `${me} cannot buy ${S(it.space).name}`, line: `It costs ${coins(it.cost)}.`, sfx: 'bump' };
    case 'buy': return { emoji: S(it.space).emoji, title: `${me} got ${S(it.space).name}!`, line: it.both ? 'Now you own both. Rent is double!' : `Rent is ${coins(game.rentFor(it.space))}.`, sfx: 'buy' };
    case 'rent': return { emoji: S(it.space).emoji, title: `${me} pays ${coins(it.paid)} to ${P(it.to)}`, line: `${S(it.space).name} is ${P(it.to)}'s place.`,
      note: [it.paid < it.due ? `Rent is ${coins(it.due)}. ${me} only has ${coins(it.paid)}.` : '', it.both ? 'Pair: rent x2!' : '', it.star ? '⭐ Star: rent x2!' : '', it.mult === 2 ? 'Card: double rent!' : ''].filter(Boolean).join(' '), sfx: 'pay' };
    case 'visit': return { emoji: S(CT.JAIL).emoji, title: `${me} is just visiting`, line: `A snack from the guard. Get ${coins(it.n)}.`, sfx: 'chime' };
    case 'norent': return { emoji: '🔒', title: `${P(it.to)} is in jail. No rent!`, line: `${me} pays nothing at ${S(it.space).name}.`, sfx: 'chime' };
    case 'jail': return it.why === 'doubles'
      ? { emoji: '🔒', title: `${me} rolled ${game.rules.doublesToJail} doubles!`, line: `Go straight to ${S(CT.JAIL).name}. Roll doubles to get out. You get ${it.tries} tries.`, note: 'No Start coins. No rent while you are in.', sfx: 'clang' }
      : { emoji: '🔒', title: `${me} goes to ${S(CT.JAIL).name}!`, line: `Roll doubles to get out. You get ${it.tries} tries.`, note: `No Start coins. No rent while you are in.`, sfx: 'clang' };
    case 'stay': return { emoji: '🔒', title: `${me} stays in ${S(CT.JAIL).name}`, line: `${it.left} more ${it.left === 1 ? 'try' : 'tries'}.`, note: it.left === 1 ? `After the last try, pay ${coins(game.rules.jailFine)}.` : '', sfx: 'clang' };
    case 'free': return it.how === 'card'
      ? { emoji: '🔑', title: `${me} uses the free card!`, line: 'Out of jail. Roll now!', sfx: 'star' }
      : it.how === 'doubles'
      ? { emoji: '🎉', title: `Doubles! ${me} is free!`, line: 'Move on your next turn.', sfx: 'star' }
      : { emoji: '💸', title: `${me} pays ${coins(it.paid)} and is free!`, line: 'Move on your next turn.', note: it.paid < it.fine ? 'Not enough coins. Pay what you have.' : '', sfx: 'pay' };
    case 'starTax': return { emoji: lastCard.emoji, title: lastCard.text, line: it.stars ? `${me} has ${it.stars} gold ${it.stars === 1 ? 'star' : 'stars'}. Pay ${coins(it.paid)}.` : `${me} has no gold stars. Pay nothing!`, note: it.paid < it.due ? 'Not enough coins. Pay what you have.' : '', sfx: it.stars ? 'pay' : 'chime' };
    case 'perPlace': return { emoji: lastCard.emoji, title: lastCard.text, line: it.count ? `${me} has ${it.count} ${it.count === 1 ? 'place' : 'places'}. Get ${coins(it.got)}.` : `${me} has no places yet. Get nothing.`, sfx: it.count ? 'shower' : 'tick' };
    case 'nobody': return { emoji: lastCard.emoji, title: lastCard.text, line: it.why === 'swap' ? 'Nobody to swap with.' : it.why === 'owned' ? 'No place to visit yet.' : 'No free place left.', note: `${me} gets ${coins(it.n)} instead.`, sfx: 'coin' };
    case 'giveFewest': return it.none
      ? { emoji: lastCard.emoji, title: lastCard.text, line: `${me} has the fewest coins!`, note: `Get ${coins(it.n)} instead.`, sfx: 'coin' }
      : { emoji: lastCard.emoji, title: lastCard.text, line: `${me} gives ${coins(it.paid)} to ${P(it.to)}.`, note: it.paid < it.n ? 'Not enough coins. Give what you have.' : '', sfx: 'pay' };
    case 'takeMost': return it.none
      ? { emoji: lastCard.emoji, title: lastCard.text, line: `${me} already has the most coins.`, note: 'Nothing happens.', sfx: 'tick' }
      : { emoji: lastCard.emoji, title: lastCard.text, line: `${me} takes ${coins(it.got)} from ${P(it.from)}.`, sfx: 'coin' };
    case 'keepcard': return { emoji: '🔑', title: `${me} keeps a free card!`, line: 'Use it to get out of jail free.', sfx: 'star' };
    case 'swap': return { emoji: '🔄', title: `${me} swaps spots with ${P(it.with)}!`, line: `${S(it.to).name} is where ${me} is now.`, sfx: 'star' };
    case 'skipNext': return { emoji: lastCard.emoji, title: lastCard.text, line: `${me} will miss the next turn.`, sfx: 'wah' };
    case 'skipped': return { emoji: '😴', title: `${me} misses this turn`, line: 'A card said so. See you next time!', sfx: 'wah' };
    case 'rollAgain': return { emoji: lastCard.emoji, title: lastCard.text, line: `${me} gets another roll.`, sfx: 'star' };
    case 'freePlace': return { emoji: S(it.space).emoji, title: `${me} gets ${S(it.space).name} free!`, line: it.both ? 'Now you own both. Rent is double!' : `Rent is ${coins(game.rentFor(it.space))}.`, sfx: 'buy' };
    case 'home': return { emoji: S(it.space).emoji, title: `${me} is at home!`, line: `${S(it.space).name} is your place.` + (it.star ? ' It has a gold star.' : ''), sfx: 'chime' };
    case 'star': return it.free
      ? { emoji: '⭐', title: `Free star for ${S(it.space).name}!`, line: `${me}'s rent there is double now.`, sfx: 'star' }
      : { emoji: '⭐', title: `${S(it.space).name} gets a star!`, line: `${me} paid ${coins(it.cost)}. Rent is double now.`, sfx: 'star' };
    case 'starnone': return { emoji: '⭐', title: 'No place for a star', line: `${me} gets ${coins(it.n)} instead.`, sfx: 'coin' };
    case 'gain': return { emoji: lastCard.emoji, title: lastCard.text, line: `${me} gets ${coins(it.n)}.`, sfx: 'coin' };
    case 'lose': return { emoji: lastCard.emoji, title: lastCard.text, line: `${me} pays ${coins(it.paid)}.`, note: it.paid < it.n ? 'Not enough coins. Pay what you have.' : '', sfx: 'pay' };
    case 'gainAll': return { emoji: lastCard.emoji, title: lastCard.text, line: `Each pal pays ${me} ${coins(it.n)}.`, note: `${me} gets ${coins(it.got)}.`, sfx: 'coin' };
    case 'loseAll': return { emoji: lastCard.emoji, title: lastCard.text, line: `${me} pays each pal ${coins(it.n)}.`, note: it.gave < it.n * (st.n - 1) ? 'Not enough coins. Pay what you have.' : '', sfx: 'pay' };
    default: return null;
  }
}
const cardLine = c => ({
  move: `Go ahead ${c.n} spaces.`, jail: `Go to ${theme().spaces[CT.JAIL].name}!`, start: `Go to ${theme().spaces[0].name}.`, star: 'Get a free gold star.',
  starTax: `Pay ${coins(c.n)} for each gold star you own.`, perPlace: `Get ${coins(c.n)} for each place you own.`,
  goto: `Go to ${theme().spaces[c.n] && theme().spaces[c.n].name}.`, nearestOwned: 'Go to the nearest place someone owns. Pay double rent!',
  back: `Go back ${c.n} spaces.`, jailFree: 'Keep this card. Use it to get out of jail free.', swap: 'Swap spots with a player you pick.',
  giveFewest: `Give ${coins(c.n)} to the player with the fewest coins.`, takeMost: `Take ${coins(c.n)} from the player with the most coins.`,
  skip: 'Miss your next turn.', again: 'Roll again!', freePlace: 'Go to the next free place. It is yours for free!',
}[c.fx]);
// Cards that show their own words first, because what follows has no card text of its own.
const CARD_WAITS = new Set(['move', 'start', 'star', 'jail', 'goto', 'nearestOwned', 'back', 'jailFree', 'swap', 'skip', 'again', 'freePlace']);

// ---------- banners ----------
// A big message that shows for a moment, such as "Mia's turn" or "Final lap!". It never needs a key.
const banners = [];
async function banner({ emoji = '', text, sub = '', color = null, ms = 1100, kind = '' }) {
  banners.push(text);
  const b = $('#banner');
  b.className = 'show ' + kind;
  b.style.setProperty('--bc', color || 'var(--accent)');
  b.replaceChildren(...[h('span', { class: 'bemo' }, emoji), h('b', null, text), sub ? h('small', null, sub) : null].filter(Boolean));
  b.hidden = false;
  spoken = plain(text + '. ' + sub);
  if (cfg.autoRead) Sound.speak(spoken);
  await sleep(ms);
  b.hidden = true; b.className = '';
}

// ---------- one turn at a time ----------
async function moveToken(it) {
  const tk = $('#tok' + it.player), n = it.steps;
  let k = it.from;
  for (let s = 0; s < n; s++) {
    k = (k + 1) % SIZE;
    const [x, y] = slot(k, it.player);
    tk.style.left = x + '%'; tk.style.top = y + '%';
    tk.classList.remove('hop'); void tk.offsetWidth; tk.classList.add('hop');
    Sound.sfx('step');
    await sleep(230);
  }
  shown.pos[it.player] = it.to;
}
function highlight(k) {
  document.querySelectorAll('.cell.active').forEach(c => c.classList.remove('active'));
  if (k != null) $('#cell' + k).classList.add('active');
}
function showWho(i) {
  const p = game.state.players[i], t = theme();
  $('#who').replaceChildren(h('span', { class: 'wtok', style: `--pc:${COLORS[i]}` }, t.tokens[p.token].emoji), h('span', null, `${p.name}'s turn`));
  $('#who').style.setProperty('--pc', COLORS[i]);
}

async function handle(it, myRun) {
  const st = game.state, t = theme();
  switch (it.ev) {
    case 'orderTurn': {
      // The opening roll: everyone rolls once, and the highest goes first.
      const me = st.players[it.player];
      rolling = it.player;
      renderPlayers(false);
      $('#who').replaceChildren(h('span', { class: 'wtok', style: `--pc:${COLORS[it.player]}` }, t.tokens[me.token].emoji), h('span', null, `${me.name} rolls`));
      $('#who').style.setProperty('--pc', COLORS[it.player]);
      $('#diewrap').dataset.value = '';
      show({ emoji: '🎲', title: it.round ? `Tie! ${me.name}, roll again!` : `${me.name}, roll to see who goes first!`, line: 'The highest roll goes first.' }, [{ label: 'Roll!' }]);
      return ask([{ id: 'roll', label: '🎲 Roll!', big: true }], 'Press Space');
    }
    case 'orderRoll': {
      const me = st.players[it.player];
      show({ emoji: '🎲', title: `${me.name} rolls…`, line: '' });
      await rollTo(it.dice);
      const [a, b] = it.dice;
      show({ emoji: '🎲', title: `A ${a} and a ${b}!`, line: `${me.name} rolled ${it.n}.` });
      const pr = $('#pc' + it.player + ' .proll'); if (pr) pr.textContent = `Rolled ${it.n}`;
      news(`${me.name} rolled ${it.n}.`);
      await sleep(700);
      return;
    }
    case 'orderTie': {
      const names = it.players.map(i => st.players[i].name);
      const who = names.length === 2 ? `${names[0]} and ${names[1]}` : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
      show({ emoji: '🤝', title: `${who} tied with ${it.n}!`, line: names.length === 2 ? 'They roll again.' : 'They all roll again.' });
      Sound.sfx('bump'); news(`${who} tied with ${it.n}.`);
      await okWait(who.length + 30);
      return;
    }
    case 'orderDone': {
      orderShown = true;
      renderPlayers(false);
      document.querySelectorAll('.proll').forEach(e => { e.textContent = ''; });
      const first = st.players[it.order[0]];
      $('#who').replaceChildren(h('span', { class: 'wtok', style: `--pc:${COLORS[first.i]}` }, t.tokens[first.token].emoji), h('span', null, `${first.name} goes first`));
      $('#who').style.setProperty('--pc', COLORS[first.i]);
      const list = it.order.map((i, k) => `${ORDINAL[k]} ${st.players[i].name}`).join(' · ');
      show({ emoji: '🏆', title: `${first.name} goes first!`, line: list, note: 'Turns go in this order.' });
      Sound.sfx('fanfare'); news(`${first.name} goes first.`);
      await okWait(list.length + 30);
      return;
    }
    case 'turn': {
      highlight(null); renderPlayers(false); showWho(it.player);
      $('#diewrap').dataset.value = '';
      const me = st.players[it.player];
      if (!it.again) await banner({ emoji: t.tokens[me.token].emoji, text: `${me.name}'s turn`, color: COLORS[it.player], ms: 1000, kind: 'turn' });
      if (it.again && it.streak === 0) show({ emoji: '🎉', title: 'Roll again!', line: 'A card gave you another roll.' }, [{ label: 'Roll!' }]);
      else if (it.again) show({ emoji: '🎉', title: 'Doubles! Roll again!', line: `That is double ${it.streak} in a row.`, note: it.streak + 1 >= game.rules.doublesToJail ? `Careful: ${game.rules.doublesToJail} doubles in a row sends you to jail!` : '' }, [{ label: 'Roll!' }]);
      else if (me.inJail) show({ emoji: '🔒', title: `Try ${me.tries + 1} of ${game.rules.jailTries}: roll doubles!`, line: `Two dice the same gets you out. ${me.tries + 1 === game.rules.jailTries ? `Last try! If not, pay ${coins(game.rules.jailFine)}.` : ''}`.trim() }, [{ label: 'Roll!' }]);
      else show({ emoji: '🎲', title: 'Roll the dice!', line: 'Press Space or the big button.' }, [{ label: 'Roll!' }]);
      const a = await ask([{ id: 'roll', label: '🎲 Roll!', big: true }], 'Press Space');
      return a;
    }
    case 'roll': {
      show({ emoji: '🎲', title: `${st.players[it.player].name} rolls…`, line: '' });
      await rollTo(it.dice);
      const [a, b] = it.dice;
      if (it.jail) show({ emoji: it.doubles ? '🎉' : '🎲', title: `A ${a} and a ${b}!`, line: it.doubles ? 'Doubles!' : 'No doubles.' });
      else if (it.tooMany) show({ emoji: '😱', title: `A ${a} and a ${b}!`, line: `That is ${it.streak} doubles in a row!`, note: 'Go straight to jail.' });
      else show({ emoji: it.doubles ? '🎉' : '🎲', title: `A ${a} and a ${b}!`, line: `${it.doubles ? 'Doubles! ' : ''}Move ${it.n} spaces.`, note: it.doubles && game.rules.doublesAgain ? 'Then roll again.' : '' });
      await sleep(it.jail || it.tooMany ? 800 : 500);
      return;
    }
    case 'move':
      await moveToken(it);
      return;
    case 'jail': {
      const tk = $('#tok' + it.player), [x, y] = slot(it.to, it.player);
      highlight(it.to); Sound.sfx('clang');
      tk.classList.add('warp'); tk.style.left = x + '%'; tk.style.top = y + '%';
      shown.pos[it.player] = it.to;
      paintCells(); renderPlayers(true);
      await sleep(500);
      tk.classList.remove('warp');
      const d = describe(it);
      show(d); news(`${d.title} ${d.line}`);
      await okWait((d.title + d.line + d.note).length);
      return;
    }
    case 'land':
      if (BOARD[it.space].type !== 'card') lastCard = null;
      highlight(it.space); renderPlayers(true); paintCells();
      // Each kind of space makes its own sound when a token lands on it.
      { const ty = BOARD[it.space].type; if (ty === 'place') Sound.sfx('plop'); else if (ty === 'gojail') Sound.sfx('siren'); }
      await sleep(200);
      return;
    case 'card': {
      lastCard = t.cards[it.card];
      Sound.sfx('card');
      const c = lastCard;
      if (CARD_WAITS.has(c.fx)) {
        show({ emoji: c.emoji, title: c.text, line: cardLine(c) });
        news(`${st.players[it.player].name}: ${c.text}`);
        await okWait((c.text + cardLine(c)).length);
      } else { show({ emoji: c.emoji, title: c.text, line: '…' }); await sleep(500); }
      return;
    }
    case 'finalLap': {
      Sound.sfx('fanfare');
      renderPlayers(false);
      await banner({ emoji: '🏁', text: 'Final lap!', sub: it.atStart ? 'This is a one lap game.' : `${st.players[it.player].name} started the last lap. The game ends when everyone finishes it.`, ms: 2300, kind: 'final' });
      return;
    }
    case 'pass-on':
      return;
    case 'buyask': {
      const s = BOARD[it.space], sp = t.spaces[it.space], me = st.players[it.player];
      const both = game.state.owner[game.partner(it.space)] === it.player;
      show({ emoji: sp.emoji, title: `Buy ${sp.name}?`, line: `It costs ${coins(it.cost)}. Rent is ${coins(s.rent)}.`, note: both ? 'You own the pair, so rent is double!' : 'Own both of a pair for double rent.' },
        [{ label: `Buy for ${coins(it.cost)}` }, { label: 'No thanks' }]);
      return ask([{ id: 'yes', label: `✅ Buy`, sub: `${coins(it.cost)}` }, { id: 'no', label: '❌ No thanks' }], 'Press 1 to buy or 2 for no thanks');
    }
    case 'starask': {
      const sp = t.spaces[it.space];
      show({ emoji: '⭐', title: `Add a gold star to ${sp.name}?`, line: `It costs ${coins(it.cost)}. Rent will be double!` }, [{ label: 'Add a star' }, { label: 'No thanks' }]);
      return ask([{ id: 'yes', label: '⭐ Add star', sub: coins(it.cost) }, { id: 'no', label: '❌ No thanks' }], 'Press 1 for a star or 2 for no thanks');
    }
    case 'pickplayer': {
      show({ emoji: '🔄', title: 'Pick a player to swap with', line: lastCard ? lastCard.text : '' }, []);
      const btns = it.ask.options.map(o => ({ id: o.id, label: t.tokens[st.players[o.player].token].emoji + ' ' + st.players[o.player].name, say: st.players[o.player].name }));
      return ask(btns, 'Use the arrows and Enter, or press a number');
    }
    case 'jailcardask': {
      const me = st.players[it.player];
      show({ emoji: '🔑', title: `${me.name} has a free card!`, line: 'Use it to get out of jail now, or keep it and try for doubles?' }, [{ label: 'Use it' }, { label: 'Keep it' }]);
      return ask([{ id: 'use', label: '🔑 Use it', sub: 'Out now. Roll!' }, { id: 'keep', label: '🎲 Keep it', sub: 'Try for doubles' }], 'Press 1 to use it or 2 to keep it');
    }
    case 'back': {
      const tk = $('#tok' + it.player);
      for (let k = 0, at = it.from; k < it.steps; k++) {
        at = (at + SIZE - 1) % SIZE;
        const [x, y] = slot(at, it.player);
        tk.style.left = x + '%'; tk.style.top = y + '%';
        Sound.sfx('step'); await sleep(230);
      }
      shown.pos[it.player] = it.to;
      return;
    }
    case 'swap': {
      for (const [who, to] of [[it.player, it.to], [it.with, it.from]]) {
        const tk = $('#tok' + who), [x, y] = slot(to, who);
        tk.classList.add('warp'); tk.style.left = x + '%'; tk.style.top = y + '%'; shown.pos[who] = to;
      }
      await sleep(550);
      document.querySelectorAll('.tok.warp').forEach(e => e.classList.remove('warp'));
      const d = describe(it);
      show(d); Sound.sfx(d.sfx); news(`${d.title} ${d.line}`);
      await okWait((d.title + d.line).length);
      return;
    }
    case 'pickstar': {
      show({ emoji: '⭐', title: 'Pick a place for a free star', line: lastCard && it.free ? lastCard.text : '' }, []);
      const btns = it.ask.options.map(o => ({ id: o.id, label: t.spaces[o.space].emoji + ' ' + t.spaces[o.space].name, say: t.spaces[o.space].name }));
      return ask(btns, 'Use the arrows and Enter, or press a number');
    }
    default: {
      const d = describe(it);
      if (!d) return;
      show(d);
      if (d.sfx) Sound.sfx(d.sfx);
      renderPlayers(true); paintCells();
      news(`${d.title}${/[.!?]$/.test(d.title) ? '' : '.'} ${d.line}`);
      if (it.ev === 'pass' || it.wait) await okWait((d.title + d.line + d.note).length);
      return;
    }
  }
}

async function loop(myRun) {
  let answer;
  while (myRun === runId) {
    const r = game.flow.next(answer); answer = undefined;
    if (r.done) break;
    const it = r.value;
    if (it.ev === 'end') { await showEnd(it, myRun); return; }
    answer = await handle(it, myRun);
    if (myRun !== runId) return;
    renderPlayers(true); paintCells();
  }
}

function startGame(fromSetup) {
  fixTokens();
  const names = cfg.players.slice(0, cfg.count).map((p, i) => ({ name: (p.name || '').trim() || 'Player ' + (i + 1), token: p.token }));
  const dup = new Set(names.map(n => n.name.toLowerCase()));
  if (dup.size !== names.length) { const e = $('#err'); if (e) e.textContent = 'Each player needs a different name.'; return; }
  Sound.unlock(); Sound.setTheme(theme()); Sound.startMusic();
  applyTheme(cfg.theme);
  // window.CT_CARDS replaces the surprise cards, so a test can draw exactly the card it wants.
  if (window.CT_CARDS) THEMES[cfg.theme] = { ...THEMES[cfg.theme], cards: window.CT_CARDS };
  // window.CT_SEED makes the dice, the cards and the first player the same every time. The tests use it.
  let lcg = window.CT_SEED;
  const rng = lcg == null ? Math.random : () => (lcg = (lcg * 48271) % 2147483647) / 2147483647;
  if (lcg != null) for (let i = 0; i < 12; i++) rng(); // the first numbers from a small seed are all small
  // Normally everyone rolls to decide the order. window.CT_FIRST is for tests that switch that off.
  const first = window.CT_FIRST != null ? Math.min(window.CT_FIRST, cfg.count - 1) : 0;
  // window.CT_RULES lets the tests change a rule, for example CT_RULES = { doublesToJail: 2 }.
  game = CT.create({ players: names, theme: theme(), laps: cfg.laps, first, rules: window.CT_RULES }, rng);
  window.__ct.game = game;
  runId++; const myRun = runId;
  orderShown = false; rolling = null;
  paused = false; input = null; lastCard = null; banners.length = 0; $('#banner').hidden = true;
  shown = { pos: names.map(() => 0), coins: [] };
  $('#setup').hidden = true; $('#end').hidden = true; $('#game').hidden = false;
  $('#players').replaceChildren(); $('#news').replaceChildren(); $('#choices').replaceChildren();
  buildBoard(); buildDice(); paintCells(); renderPlayers(false); paintTools();
  const roll = !window.CT_RULES || window.CT_RULES.rollForOrder !== false;
  orderShown = !roll;
  show({ emoji: theme().emoji, title: roll ? 'Roll to see who goes first!' : `${names[first].name} goes first!`, line: `${theme().name} time. Have fun!` });
  mode = 'busy';
  setTimeout(() => loop(myRun), FAST ? 0 : 900);
}

// ---------- the end ----------
async function showEnd(it, myRun) {
  const st = game.state, t = theme(), root = $('#end');
  mode = 'busy'; input = null; highlight(null); renderPlayers(false);
  Sound.stopMusic();
  let skip = false;
  const wait = async ms => { if (!skip) await sleep(ms); };
  root.replaceChildren();
  root.hidden = false;
  const head = h('h1', null, '🏁 Counting the coins!');
  const cols = h('div', { class: 'ecols' });
  const foot = h('div', { class: 'efoot' });
  root.append(head, cols, foot, h('p', { class: 'hintline' }, 'Press Enter to skip'));
  const colEls = st.scores.map(s => {
    const p = st.players[s.player];
    const col = h('div', { class: 'ecol', id: 'ecol' + s.player, style: `--pc:${COLORS[s.player]}` },
      h('div', { class: 'etop' }, h('span', { class: 'ptok' }, t.tokens[p.token].emoji), h('b', null, p.name)),
      h('div', { class: 'erows' }),
      h('div', { class: 'etotal' }, h('span', null, 'Total'), h('b', { class: 'tnum' }, '0')));
    cols.append(col); return col;
  });
  window.__ct.endSkip = () => { skip = true; };
  mode = 'end-anim';
  const run = Array(st.n).fill(0);
  const bump = (i, add) => {
    run[i] += add;
    colEls[i].querySelector('.tnum').textContent = run[i];
  };
  const addRow = (i, emoji, label, val, extra) => {
    const rows = colEls[i].querySelector('.erows');
    rows.append(h('div', { class: 'erow' + (extra ? ' ' + extra : '') }, h('span', null, emoji + ' ' + label), h('b', null, '+' + val)));
    Sound.sfx(extra === 'star' ? 'star' : 'coin');
  };
  await wait(500);
  // Coins first, then each place.
  for (const s of st.scores) { addRow(s.player, '🪙', 'Coins', s.coins); bump(s.player, s.coins); }
  await wait(900);
  const most = Math.max(...st.scores.map(s => s.places.length));
  for (let k = 0; k < most; k++) {
    for (const s of st.scores) {
      const pl = s.places[k]; if (!pl) continue;
      addRow(s.player, t.spaces[pl.space].emoji, t.spaces[pl.space].name + (pl.star ? ' ⭐' : ''), pl.value, pl.star ? 'star' : '');
      bump(s.player, pl.value);
    }
    await wait(600);
  }
  await wait(600);
  head.textContent = '🏆 The winner!';
  const wins = it.winners.map(i => st.players[i]);
  colEls.forEach((c, i) => c.classList.toggle('win', it.winners.includes(i)));
  const msg = wins.length === 1 ? `${wins[0].name} wins with ${st.scores[wins[0].i].total}!` : `A tie! ${wins.map(w => w.name).join(' and ')} win with ${st.scores[wins[0].i].total}!`;
  foot.append(h('h2', { id: 'winner' }, msg));
  spoken = plain(msg); if (cfg.autoRead) Sound.speak(spoken);
  Sound.sfx('win');
  for (let i = 0; i < 24; i++) root.append(h('i', { class: 'confetti', style: `left:${Math.random() * 100}%;animation-delay:${Math.random() * 1.5}s;background:${CONFETTI[i % 6]}` }));
  foot.append(
    h('button', { type: 'button', class: 'primary', id: 'again', onclick: () => { Sound.unlock(); startGame(false); } }, '🔁 Play again ', h('kbd', null, 'Enter')),
    h('button', { type: 'button', id: 'change', onclick: () => { runId++; renderSetup('start'); } }, '👥 New players'));
  mode = 'end';
  $('#again').focus();
}

// ---------- menu (pause and how to play) ----------
function openMenu(kind) {
  const o = $('#overlay'), m = $('#menu');
  paused = true; Sound.stopSpeaking();
  const close = () => { o.hidden = true; paused = false; if (game && mode !== 'setup' && mode !== 'end') Sound.startMusic(); const f = input && $('#choices .choice'); if (f) f.focus(); };
  m.replaceChildren();
  if (kind === 'how') {
    m.append(h('h2', null, '❓ How to play'),
      h('ol', { class: 'how' },
        h('li', null, '🎲 At the start everyone rolls. The highest roll goes first, and play follows the rolls.'),
        h('li', null, '🎲 Roll the two dice. Move that many spaces.'),
        h('li', null, '🎉 Rolled doubles (both dice the same)? Roll again! But 3 doubles in a row sends you to jail.'),
        h('li', null, '🏠 Land on a place nobody owns? You can buy it.'),
        h('li', null, '🪙 Land on a place that is owned? Pay rent to its owner.'),
        h('li', null, '👫 Own both places of a pair? Rent is double!'),
        h('li', null, '⭐ A gold star on a place makes its rent double again.'),
        h('li', null, '🎁 Surprise spaces give you a card: coins, trips, swapping spots, repairs for your gold stars, a free card for jail, and more.'),
        h('li', null, '🏁 Pass Start to get coins. The player with the fewest coins gets a bonus.'),
        h('li', null, '🔒 Landing on the corner that says to go to jail, or a card, sends you to jail. In jail you get no rent. Roll doubles on one of 3 tries to get out. If you miss all 3, pay 3 coins.'),
        h('li', null, '🏁 A banner says Final lap when the last lap starts.'),
        h('li', null, '🏆 After the last lap, the most coins plus places wins!'),
        h('li', null, '😊 Nobody goes out. If you cannot pay, pay what you have.')),
      h('p', { class: 'keys' }, 'Keys: Space or Enter = go, 1 2 3 = pick, arrows = move, R = read aloud, M = sound, N = music, Esc = pause'),
      h('button', { type: 'button', class: 'primary', id: 'closemenu', onclick: close }, 'OK'));
    spoken = 'Everyone rolls at the start, and the highest roll goes first. Roll the two dice and move. Buy places. Pay rent when you land on a place that is owned. Own both places of a pair for double rent. A gold star doubles it again. Doubles give you another roll, but three doubles in a row sends you to jail. Some spaces send you to jail. In jail you get no rent. Roll doubles on one of three tries to get out, or pay three coins. After the last lap, the most coins and places wins.';
  } else {
    m.append(h('h2', null, '⏸️ Paused'),
      h('button', { type: 'button', class: 'primary', id: 'resume', onclick: close }, '▶️ Go on'),
      h('button', { type: 'button', onclick: () => { close(); setTimeout(() => openMenu('how'), 0); } }, '❓ How to play'),
      h('button', { type: 'button', id: 'pmute', onclick: () => { Sound.unlock(); Sound.setMuted(!Sound.muted); pm(); } }),
      h('button', { type: 'button', id: 'pmusic', onclick: () => { Sound.unlock(); Sound.setMusic(!Sound.musicOn); pm(); } }),
      h('button', { type: 'button', id: 'quit', onclick: () => { o.hidden = true; paused = false; runId++; Sound.stopMusic(); renderSetup('start'); } }, '🏠 Stop and start over'));
    const pm = () => { $('#pmute').textContent = Sound.muted ? '🔇 Sound is off' : '🔊 Sound is on'; $('#pmusic').textContent = Sound.musicOn ? '🎵 Music is on' : '🎵 Music is off'; };
    pm();
  }
  o.hidden = false;
  m._close = close;
  (m.querySelector('.primary') || m.querySelector('button')).focus();
}
const menuOpen = () => !$('#overlay').hidden;

function paintTools() {
  const mb = $('#mutebtn'), mu = $('#musicbtn'), rb = $('#readbtn');
  mb.innerHTML = (Sound.muted ? '🔇 Sound off' : '🔊 Sound') + ' <kbd>M</kbd>';
  mu.innerHTML = (Sound.musicOn ? '🎵 Music' : '🎵 Music off') + ' <kbd>N</kbd>';
  rb.disabled = !Sound.canSpeak;
}

function readAloud() {
  if (Sound.speaking()) { Sound.stopSpeaking(); return; }
  Sound.unlock();
  Sound.speak(spoken);
}

// ---------- keys ----------
document.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const tag = (e.target.tagName || '').toLowerCase();
  const typing = tag === 'input' && e.target.type === 'text';
  const k = e.key;
  if (mode === 'setup') {
    if (menuOpen()) { if (k === 'Escape' || k === 'Enter' && tag !== 'button') { $('#menu')._close(); e.preventDefault(); } return; }
    if (typing) { if (k === 'Enter') { e.preventDefault(); startGame(true); } return; }
    if (tag === 'select') return;
    if (k === 'Enter' && tag !== 'button') { e.preventDefault(); startGame(true); }
    if (k === 'm' || k === 'M') { Sound.unlock(); Sound.setMuted(!Sound.muted); }
    if (k === 'n' || k === 'N') { Sound.unlock(); Sound.setMusic(!Sound.musicOn); }
    return;
  }
  if (menuOpen()) {
    if (k === 'Escape') { $('#menu')._close(); e.preventDefault(); }
    if (k === 'r' || k === 'R') readAloud();
    return;
  }
  if (k === 'Escape' || k === 'p' || k === 'P') { e.preventDefault(); if (mode !== 'end' && mode !== 'end-anim') openMenu('pause'); return; }
  if (k === 'r' || k === 'R') { readAloud(); return; }
  if (k === 'm' || k === 'M') { Sound.unlock(); Sound.setMuted(!Sound.muted); return; }
  if (k === 'n' || k === 'N') { Sound.unlock(); Sound.setMusic(!Sound.musicOn); return; }
  if (mode === 'end-anim') { if (k === 'Enter' || k === ' ') { e.preventDefault(); window.__ct.endSkip && window.__ct.endSkip(); } return; }
  if (mode === 'end') { if (k === 'Enter' && tag !== 'button') { e.preventDefault(); Sound.unlock(); startGame(false); } return; }
  if (!input) return;
  if (input.type === 'ok') { if (k === 'Enter' || k === ' ') { e.preventDefault(); Sound.unlock(); input.go(); } return; }
  if (input.type === 'ask') {
    if (k === 'ArrowRight' || k === 'ArrowDown') { e.preventDefault(); select(1); }
    else if (k === 'ArrowLeft' || k === 'ArrowUp') { e.preventDefault(); select(-1); }
    else if (k === 'Enter' || k === ' ') { e.preventDefault(); choose(input.sel); }
    else if (/^[1-9]$/.test(k)) { e.preventDefault(); choose(Number(k) - 1); }
  }
});

// ---------- buttons on the game screen ----------
$('#readbtn').onclick = readAloud;
$('#mutebtn').onclick = () => { Sound.unlock(); Sound.setMuted(!Sound.muted); };
$('#musicbtn').onclick = () => { Sound.unlock(); Sound.setMusic(!Sound.musicOn); };
$('#pausebtn').onclick = () => { if (mode !== 'end' && mode !== 'end-anim') openMenu('pause'); };
Sound.onChange(() => { if (game) paintTools(); });

// A hook for the tests. It only reads what is on screen.
window.__ct = { get mode() { return mode; }, get paused() { return paused; }, game: null, cfg, banners,
  get q() { return input && input.type === 'ask' ? { buttons: input.buttons.map(b => ({ id: b.id, off: !!b.disabled })) } : null; } };

renderSetup();
})();
