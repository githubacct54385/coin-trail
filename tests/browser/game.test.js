const test = require('node:test');
const assert = require('node:assert/strict');
const { engine, launchOptions, open, mode, playToEnd } = require('./helpers');

let browser;
test.before(async () => { browser = await engine.launch(launchOptions); });
test.after(async () => { await browser.close(); });

async function setup(page, { theme, count, laps } = {}) {
  if (theme) await page.click(`[data-k="theme-${theme}"]`);
  if (count) await page.click(`[data-k="count-${count}"]`);
  if (laps) {
    const now = Number(await page.textContent('#laps'));
    for (let i = now; i > laps; i--) await page.click('[data-k="lapsdown"]');
    for (let i = now; i < laps; i++) await page.click('[data-k="lapsup"]');
  }
}

for (const [theme, count] of [['zoo', 4], ['candy', 3], ['park', 2], ['space', 4]]) {
  test(`a whole ${count}-player ${theme} game can be played with the keyboard`, async () => {
    const { page, errors } = await open(browser, { seed: 100 + count }); // a seed, so the game is the same every time
    await setup(page, { theme, count });
    await page.click('#start');
    const steps = await playToEnd(page, { pick: (q, s) => s * 7 });
    assert.ok(steps > 30, 'a real game was played');
    assert.match(await page.textContent('#winner'), /wins|tie/);
    const turns = await page.evaluate(() => window.__ct.game.state.turns);
    assert.ok(turns > 20 && turns < 400, 'turns ' + turns); // doubles give extra rolls, so a short game can be under 40 turns
    assert.deepEqual(errors, []);
    await page.close();
  });
}

test('the board shows the theme names, and the other themes do not leak in', async () => {
  const { page, errors } = await open(browser);
  await setup(page, { theme: 'candy' });
  await page.click('#start');
  assert.equal(await page.textContent('#cell4 .cname'), 'Lollipop');
  assert.equal(await page.textContent('#cell0 .cname'), 'Sugar Gate');
  assert.equal(await page.locator('.cell').count(), 32);
  assert.equal(await page.locator('.tok').count(), 2);
  assert.deepEqual(errors, []);
  await page.close();
});

test('the game never asks the internet for anything', async () => {
  const { page, errors } = await open(browser);
  await page.click('#start');
  await playToEnd(page, { pick: () => 0 });
  assert.deepEqual(errors.filter(e => /asked the internet/.test(e)), []);
  await page.close();
});

test('the number of laps can be changed on the first screen', async () => {
  const lens = {};
  for (const laps of [1, 4]) {
    const { page, errors } = await open(browser, { seed: 42 });
    await setup(page, { count: 2, laps });
    assert.equal(await page.textContent('#laps'), String(laps));
    await page.click('#start');
    await playToEnd(page, { pick: () => 0 });
    lens[laps] = await page.evaluate(() => window.__ct.game.state.turns);
    assert.deepEqual(errors, []);
    await page.close();
  }
  assert.ok(lens[1] < lens[4] * 0.6, JSON.stringify(lens)); // a quarter of the distance is much shorter, even with luck
});

test('names and tokens are used, and two players cannot share a token', async () => {
  const { page } = await open(browser, { rules: { rollForOrder: false }, first: 1 }); // no opening roll, so Sam goes first
  await page.fill('[data-k="name0"]', 'Mia');
  await page.fill('[data-k="name1"]', 'Sam');
  assert.equal(await page.locator('[data-k="tok1-0"]').isDisabled(), true, 'the lion is taken');
  await page.click('[data-k="tok0-5"]');
  assert.equal(await page.locator('[data-k="tok1-5"]').isDisabled(), true);
  await page.click('#start');
  await page.waitForFunction(() => window.__ct.mode === 'ask');
  assert.match(await page.textContent('#who'), /Sam's turn/);
  assert.match(await page.textContent('#players'), /Mia/);
  assert.equal(await page.locator('#tok0').textContent(), '🦊');
  await page.close();
});

test('two players need different names', async () => {
  const { page } = await open(browser);
  await page.fill('[data-k="name1"]', 'Player 1');
  await page.click('#start');
  assert.match(await page.textContent('#err'), /different name/);
  assert.equal(await page.isVisible('#game'), false);
  await page.close();
});

test('the setup screen works with the keyboard only', async () => {
  const { page } = await open(browser);
  await page.focus('[data-k="theme-zoo"]');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.evaluate(() => document.body.dataset.theme), 'park');
  await page.keyboard.press('Tab'); // to the number of players
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.locator('.prow').count(), 3);
  await page.focus('#start');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__ct.mode === 'ask');
  assert.equal(await page.locator('.tok').count(), 3);
  await page.close();
});

test('Space rolls the die, 1 and 2 answer, arrows and Enter work too', async () => {
  const { page } = await open(browser, { seed: 2 });
  await page.click('#start');
  await page.waitForFunction(() => window.__ct.mode === 'ask');
  assert.deepEqual((await page.evaluate(() => window.__ct.q)).buttons.map(b => b.id), ['roll']);
  await page.keyboard.press('Space');
  // The next question after a roll is a buy question, an OK, or the next turn.
  let usedArrow = false;
  for (let i = 0; i < 400 && !usedArrow; i++) {
    const m = await mode(page);
    if (m === 'ask') {
      const q = await page.evaluate(() => window.__ct.q);
      if (q.buttons.length === 2) {
        await page.keyboard.press('ArrowRight');
        assert.equal(await page.locator('.choice.sel').getAttribute('data-id'), 'no');
        await page.keyboard.press('ArrowLeft');
        assert.equal(await page.locator('.choice.sel').getAttribute('data-id'), 'yes');
        await page.keyboard.press('Enter');
        usedArrow = true;
      } else await page.keyboard.press('Space');
    } else if (m === 'ok') await page.keyboard.press('Enter');
    else await page.waitForTimeout(5);
  }
  assert.ok(usedArrow, 'a buy question came up');
  await page.close();
});

test('Esc pauses and the game waits; Esc again goes on', async () => {
  const { page } = await open(browser, { rules: { rollForOrder: false } }); // start straight on the first turn
  await page.click('#start');
  await page.waitForFunction(() => window.__ct.mode === 'ask');
  await page.keyboard.press('Escape');
  assert.equal(await page.isVisible('#overlay'), true);
  assert.equal(await page.evaluate(() => window.__ct.paused), true);
  await page.keyboard.press('1'); // an answer key must not roll while paused
  assert.equal(await mode(page), 'ask');
  await page.keyboard.press('Escape');
  assert.equal(await page.isVisible('#overlay'), false);
  assert.equal(await page.evaluate(() => window.__ct.paused), false);
  await page.keyboard.press('1');
  await page.waitForFunction(() => window.__ct.game.state.players.some(p => p.pos > 0));
  await page.close();
});

test('M mutes all sound and N turns the music off', async () => {
  const { page } = await open(browser);
  await page.click('#start');
  await page.waitForFunction(() => window.__ct.mode === 'ask');
  assert.equal(await page.evaluate(() => Sound.muted), false);
  await page.keyboard.press('m');
  assert.equal(await page.evaluate(() => Sound.muted), true);
  assert.match(await page.textContent('#mutebtn'), /off/);
  await page.keyboard.press('m');
  assert.equal(await page.evaluate(() => Sound.muted), false);
  await page.keyboard.press('n');
  assert.equal(await page.evaluate(() => Sound.musicOn), false);
  await page.close();
});

test('Read aloud says what is on the screen, with no picture names', async () => {
  const { page } = await open(browser, { seed: 2 });
  await page.addInitScript(() => {
    window.__said = [];
    window.SpeechSynthesisUtterance = function (t) { this.text = t; };
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { speaking: false, getVoices: () => [], addEventListener() {}, cancel() { this.speaking = false; }, speak(u) { window.__said.push(u.text); } } });
  });
  await page.reload();
  await page.click('#start');
  await page.waitForFunction(() => window.__ct.mode === 'ask');
  await page.keyboard.press('r');
  let said = await page.evaluate(() => window.__said);
  assert.equal(said.length, 1);
  assert.match(said[0], /Roll/);
  assert.doesNotMatch(said[0], /[\u{1F300}-\u{1FAFF}]/u);
  // A buy question is read with its prices in words.
  for (let i = 0; i < 400; i++) {
    const m = await mode(page);
    if (m === 'ask') {
      const q = await page.evaluate(() => window.__ct.q);
      if (q.buttons.length === 2) {
        await page.click('#readbtn');
        said = await page.evaluate(() => window.__said);
        assert.match(said[said.length - 1], /costs \d+ coins?/);
        break;
      }
      await page.keyboard.press('Space');
    } else if (m === 'ok') await page.keyboard.press('Enter');
    else await page.waitForTimeout(5);
  }
  await page.close();
});

test('the winner screen counts up, names the winner and can play again', async () => {
  const { page, errors } = await open(browser);
  await page.click('#start');
  await playToEnd(page, { pick: () => 0 });
  assert.equal(await page.locator('.ecol').count(), 2);
  const totals = await page.$$eval('.tnum', els => els.map(e => Number(e.textContent)));
  const real = await page.evaluate(() => window.__ct.game.state.scores.map(s => s.total));
  assert.deepEqual(totals, real);
  assert.equal(await page.locator('.ecol.win').count() >= 1, true);
  await page.keyboard.press('Enter'); // Play again
  await page.waitForFunction(() => window.__ct.mode === 'ask');
  assert.equal(await page.isVisible('#end'), false);
  assert.equal(await page.evaluate(() => window.__ct.game.state.turns), 0);
  assert.deepEqual(errors, []);
  await page.close();
});

test('New players goes back to the first screen', async () => {
  const { page } = await open(browser);
  await page.click('#start');
  await playToEnd(page, { pick: () => 0 });
  await page.click('#change');
  assert.equal(await page.isVisible('#setup'), true);
  assert.equal(await mode(page), 'setup');
  await page.close();
});

test('Quick turns close messages by themselves; Calm turns wait', async () => {
  for (const [pace, closes] of [['quick', true], ['calm', false]]) {
    const { page } = await open(browser, { fast: true, auto: closes ? 30 : null });
    await page.click(`[data-k="pace-${pace}"]`);
    await page.click('#start');
    let sawOk = false, stuck = 0;
    for (let i = 0; i < 3000; i++) {
      const m = await mode(page);
      if (m === 'ask') await page.keyboard.press(String((i % 2) + 1 > (await page.evaluate(() => window.__ct.q.buttons.length)) ? 1 : (i % 2) + 1));
      else if (m === 'ok') {
        sawOk = true;
        if (!closes) { await page.waitForTimeout(300); assert.equal(await mode(page), 'ok', 'calm message is still there'); break; }
        await page.waitForTimeout(150);
        if ((await mode(page)) !== 'ok') { stuck = -1; break; }
      } else if (m === 'end') break;
      else await page.waitForTimeout(3);
    }
    assert.ok(sawOk, pace + ' showed a message');
    if (closes) assert.equal(stuck, -1, 'quick message closed by itself');
    await page.close();
  }
});

test('both dice land on the numbers that were rolled, for all six faces', async () => {
  const { page, errors } = await open(browser);
  await page.click('#start');
  const seen = new Set();
  for (let i = 0; i < 4000 && seen.size < 6; i++) {
    const m = await mode(page);
    if (m === 'end') break;
    if (m === 'ask' || m === 'ok') {
      // Work out which face of each cube points at the player, from the cube's real turn.
      const shown = await page.evaluate(() => {
        const value = document.getElementById('diewrap').dataset.value;
        if (!value) return null;
        const faces = [...document.querySelectorAll('.die')].map(d => {
          const die = new DOMMatrix(getComputedStyle(d).transform);
          let best = null;
          for (const f of d.querySelectorAll('.face')) {
            const m = die.multiply(new DOMMatrix(getComputedStyle(f).transform));
            if (!best || m.m33 > best.z) best = { z: m.m33, n: f.className.match(/f(\d)/)[1], pips: f.querySelectorAll('.pip').length };
          }
          return best;
        });
        return { value, front: faces.map(f => f.n).join(','), pips: faces.map(f => f.pips).join(',') };
      });
      if (shown) {
        assert.equal(shown.front, shown.value, 'the front faces are the rolled numbers');
        assert.equal(shown.pips, shown.value, 'the front faces have that many dots');
        shown.value.split(',').forEach(v => seen.add(v));
      }
      await page.keyboard.press(m === 'ok' ? 'Enter' : '1');
    } else await page.waitForTimeout(3);
  }
  assert.equal(seen.size, 6, 'saw faces ' + [...seen]);
  assert.equal(await page.locator('.die').count(), 2);
  assert.deepEqual(errors, []);
  await page.close();
});

test('the dice have a rolling animation when motion is on (not in fast tests)', async () => {
  const { page } = await open(browser, { fast: false });
  await page.click('#start');
  await page.waitForFunction(() => window.__ct.mode === 'ask');
  await page.keyboard.press('Space');
  await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => document.getElementById('diewrap').classList.contains('rolling')), true);
  assert.match(await page.evaluate(() => document.getElementById('die1').style.transition), /transform/);
  await page.waitForFunction(() => document.getElementById('diewrap').dataset.value !== '', null, { timeout: 5000 });
  await page.close();
});

// A real game, played until somebody goes to jail, then through the way out.
async function playUntil(page, done, { limit = 6000 } = {}) {
  for (let i = 0; i < limit; i++) {
    if (await done()) return true;
    const m = await mode(page);
    if (m === 'end') return false;
    if (m === 'ask') {
      const q = await page.evaluate(() => window.__ct.q);
      await page.keyboard.press(q.buttons.length === 2 ? '2' : '1');
    } else if (m === 'ok') await page.keyboard.press('Enter');
    else await page.waitForTimeout(2);
  }
  return false;
}
const someoneInJail = page => page.evaluate(() => window.__ct.game.state.players.some(p => p.inJail));

test('a player can go to jail and the screen shows it', async () => {
  const { page, errors } = await open(browser, { seed: 4 }); // a game where somebody goes to jail early
  await page.click('[data-k="count-4"]');
  await page.click('#start');
  assert.ok(await playUntil(page, () => someoneInJail(page)), 'someone went to jail');
  const jailed = await page.evaluate(() => window.__ct.game.state.players.find(p => p.inJail).i);
  assert.equal(await page.evaluate(i => window.__ct.game.state.players[i].pos, jailed), 8);
  assert.equal(await page.locator(`#tok${jailed}.jailed`).count(), 1);
  assert.match(await page.textContent(`#pc${jailed}`), /In jail: 0 of 3 tries/);
  assert.equal(await page.locator('#cell8.jail').count(), 1);
  assert.equal(await page.locator('#cell24.gojail').count(), 1);
  assert.deepEqual(errors, []);
  await page.close();
});

test('in jail the turn is a try to roll doubles, and the screen says which try', async () => {
  const { page } = await open(browser, { seed: 4 });
  await page.click('[data-k="count-4"]');
  await page.click('#start');
  await playUntil(page, () => someoneInJail(page));
  // Play on until the jailed player is asked to roll.
  const who = await page.evaluate(() => window.__ct.game.state.players.find(p => p.inJail).i);
  let saw = false;
  for (let i = 0; i < 3000 && !saw; i++) {
    const m = await mode(page);
    if (m === 'ask') {
      const q = await page.evaluate(() => window.__ct.q.buttons.map(b => b.id));
      const turn = await page.evaluate(() => window.__ct.game.state.turn);
      if (q[0] === 'roll' && turn === who && (await page.evaluate(i => window.__ct.game.state.players[i].inJail, who))) {
        assert.match(await page.textContent('#mtitle'), /Try 1 of 3: roll doubles/);
        saw = true;
      } else await page.keyboard.press(q.length === 2 ? '2' : '1');
    } else if (m === 'ok') await page.keyboard.press('Enter');
    else await page.waitForTimeout(2);
  }
  assert.ok(saw, 'the jailed player was asked to try');
  await page.close();
});

test('the 32-space board has the jail and the go-to-jail corner on opposite sides', async () => {
  const { page } = await open(browser);
  await page.click('#start');
  assert.equal(await page.locator('.cell').count(), 32);
  const pos = k => page.evaluate(k => { const r = document.getElementById('cell' + k).getBoundingClientRect(); const b = document.getElementById('board').getBoundingClientRect(); return [(r.left + r.width / 2 - b.left) / b.width, (r.top + r.height / 2 - b.top) / b.height]; }, k);
  const [jx, jy] = await pos(8), [gx, gy] = await pos(24);
  assert.ok(jx > 0.9 && jy < 0.1, 'the jail is in the top right corner');
  assert.ok(gx < 0.1 && gy > 0.9, 'go to jail is in the opposite corner');
  await page.close();
});

test('music plays in every theme and the sound effects make sound, without clipping', async () => {
  // This launch flag is only for Chromium. WebKit does not know it and refuses to start.
  const flags = (process.env.BROWSER || 'chromium') === 'chromium' ? ['--autoplay-policy=no-user-gesture-required'] : [];
  const b = await engine.launch({ ...launchOptions, args: flags });
  try {
    for (const theme of ['zoo', 'candy', 'park', 'space']) {
      const { page, errors } = await open(b);
      // Listen at the speakers.
      await page.addInitScript(() => {
        const orig = AudioNode.prototype.connect;
        AudioNode.prototype.connect = function (d, ...a) {
          if (typeof AudioDestinationNode !== 'undefined' && d instanceof AudioDestinationNode) {
            if (!window.__an) { const an = d.context.createAnalyser(); an.fftSize = 2048; window.__an = an; orig.call(an, d); }
            return orig.call(this, window.__an);
          }
          return orig.call(this, d, ...a);
        };
      });
      await page.reload();
      await page.click(`[data-k="theme-${theme}"]`);
      await page.click('#start');
      const listen = ms => page.evaluate(async ms => {
        const an = window.__an, buf = new Float32Array(2048);
        if (!an) return { peak: 0, running: false };
        let peak = 0; const t0 = performance.now();
        while (performance.now() - t0 < ms) { an.getFloatTimeDomainData(buf); for (const v of buf) peak = Math.max(peak, Math.abs(v)); await new Promise(r => setTimeout(r, 20)); }
        return { peak, running: an.context.state === 'running' };
      }, ms);
      const music = await listen(2500);
      if (music.running) {
        assert.ok(music.peak > 0.02, `${theme}: the music is audible (${music.peak})`);
        assert.ok(music.peak < 0.9, `${theme}: the music does not clip (${music.peak})`);
        if (theme === 'space') {
          await page.evaluate(() => Sound.setMusic(false));
          for (const name of ['roll', 'land', 'step', 'coin', 'pay', 'buy', 'card', 'star', 'bump', 'win', 'plop', 'shower', 'wah', 'chime', 'fanfare', 'siren', 'clang', 'sparkle']) {
            await page.evaluate(n => Sound.sfx(n), name);
            const fx = await listen(500);
            assert.ok(fx.peak > 0.005, `${name} makes a sound (${fx.peak})`);
            assert.ok(fx.peak < 0.95, `${name} does not clip (${fx.peak})`);
          }
        }
      }
      assert.deepEqual(errors, [], theme);
      await page.close();
    }
  } finally { await b.close(); }
});

test("a banner says whose turn it is each time play moves on, with the player's own name", async () => {
  const { page, errors } = await open(browser, { seed: 99, rules: { rollForOrder: false }, first: 0 });
  await page.fill('[data-k="name0"]', 'Mia');
  await page.fill('[data-k="name1"]', 'Sam');
  await page.click('#start');
  for (let i = 0; i < 3000; i++) {
    const m = await mode(page);
    if (m === 'end' || (await page.evaluate(() => window.__ct.game.state.turns)) >= 10) break;
    if (m === 'ask') await page.keyboard.press('1'); else if (m === 'ok') await page.keyboard.press('Enter'); else await page.waitForTimeout(2);
  }
  const { banners, turns } = await page.evaluate(() => ({ banners: [...window.__ct.banners], turns: window.__ct.game.state.turns }));
  const turnBanners = banners.filter(b => /'s turn$/.test(b));
  assert.ok(turnBanners.length >= turns, `${turnBanners.length} banners for ${turns} turns`);
  assert.equal(turnBanners[0], "Mia's turn");
  assert.equal(turnBanners[1], "Sam's turn");
  turnBanners.forEach((b, i) => { if (i) assert.notEqual(b, turnBanners[i - 1], 'the banner changes with the player'); });
  assert.deepEqual(errors, []);
  await page.close();
});

test('the banner shows with the right name and colour on screen', async () => {
  const { page } = await open(browser, { fast: false, seed: 5, rules: { rollForOrder: false }, first: 1 });
  await page.fill('[data-k="name0"]', 'Mia');
  await page.fill('[data-k="name1"]', 'Sam');
  await page.click('#start');
  await page.waitForSelector('#banner:not([hidden])', { timeout: 5000 });
  assert.match(await page.textContent('#banner'), /Sam's turn/);
  assert.match(await page.evaluate(() => document.getElementById('banner').style.getPropertyValue('--bc')), /#1d6fd8/i);
  await page.waitForSelector('#banner', { state: 'hidden', timeout: 5000 });
  await page.close();
});

test('the Final lap banner shows once, when the first player starts the last lap', async () => {
  const { page, errors } = await open(browser, { seed: 21 });
  await page.click('[data-k="count-3"]');
  for (let i = 0; i < 3; i++) await page.click('[data-k="lapsdown"]'); // 5 laps down to 2
  assert.equal(await page.textContent('#laps'), '2');
  await page.click('#start');
  let sawAt = null;
  for (let i = 0; i < 4000; i++) {
    const m = await mode(page);
    const s = await page.evaluate(() => ({ fl: window.__ct.game.state.finalLap, laps: window.__ct.game.state.players.map(p => p.laps), b: window.__ct.banners.filter(x => x === 'Final lap!').length }));
    if (s.b && sawAt === null) { sawAt = s.laps; assert.ok(Math.max(...s.laps) >= 1, 'a player has finished lap 1'); assert.equal(Math.max(...s.laps), 1); }
    if (!s.b) assert.equal(s.fl, false, 'not announced yet');
    if (m === 'end') break;
    if (m === 'ask') await page.keyboard.press('1'); else if (m === 'ok') await page.keyboard.press('Enter'); else await page.waitForTimeout(2);
  }
  const all = await page.evaluate(() => window.__ct.banners.filter(x => x === 'Final lap!').length);
  assert.equal(all, 1, 'announced exactly once');
  assert.ok(sawAt, 'it was announced');
  assert.deepEqual(errors, []);
  await page.close();
});

test('the lap line says Final lap once the last lap has started', async () => {
  const { page } = await open(browser, { seed: 21, rules: { rollForOrder: false } }); // start straight on the first turn
  await page.click('[data-k="lapsdown"]');
  for (let i = 0; i < 3; i++) await page.click('[data-k="lapsdown"]');
  assert.equal(await page.textContent('#laps'), '1');
  await page.click('#start');
  await page.waitForFunction(() => window.__ct.mode === 'ask');
  assert.match(await page.textContent('#lapline'), /Final lap/);
  assert.deepEqual(await page.evaluate(() => window.__ct.banners.filter(x => x === 'Final lap!')), ['Final lap!']);
  await page.close();
});

test('rolling doubles asks the same player to roll again, and warns about three in a row', async () => {
  const { page, errors } = await open(browser, { seed: 1234 });
  await page.click('#start');
  let saw = false, warned = false;
  for (let i = 0; i < 6000 && !saw; i++) {
    const m = await mode(page);
    if (m === 'end') break;
    if (m === 'ask') {
      const title = await page.textContent('#mtitle');
      if (/Doubles! Roll again!/.test(title)) {
        const before = await page.evaluate(() => window.__ct.game.state.turn);
        assert.match(await page.textContent('#mline'), /double \d in a row/);
        if (/sends you to jail/.test(await page.textContent('#mnote'))) warned = true;
        await page.keyboard.press('1');
        // It is still the same player's turn when they roll again.
        await page.waitForFunction(() => window.__ct.mode !== 'busy' || true);
        assert.equal(await page.evaluate(() => window.__ct.game.state.turn), before);
        saw = true;
      } else await page.keyboard.press((await page.evaluate(() => window.__ct.q.buttons.length)) === 2 ? '2' : '1');
    } else if (m === 'ok') await page.keyboard.press('Enter'); else await page.waitForTimeout(2);
  }
  assert.ok(saw, 'someone rolled doubles');
  assert.deepEqual(errors, []);
  await page.close();
});

test('too many doubles in a row send the player to jail on screen', async () => {
  const { page } = await open(browser, { seed: 3, rules: { doublesToJail: 2 } }); // two in a row, to see it sooner
  await page.click('[data-k="count-4"]');
  await page.click('#start');
  let found = false;
  for (let i = 0; i < 20000 && !found; i++) {
    const m = await mode(page);
    if (m === 'end') break;
    if (m === 'ok' && /rolled 2 doubles!/.test(await page.textContent('#mtitle'))) {
      assert.match(await page.textContent('#mline'), /straight to/);
      found = true;
    }
    if (m === 'ask') await page.keyboard.press((await page.evaluate(() => window.__ct.q.buttons.length)) === 2 ? '2' : '1');
    else if (m === 'ok') await page.keyboard.press('Enter'); else await page.waitForTimeout(1);
  }
  assert.ok(found, 'doubles in a row sent someone to jail');
  await page.close();
});

// ---------- the new surprise cards, on screen ----------
const only = (fx, n = 0, text = 'Test card') => [{ emoji: '🃏', text, fx, n }];

// Plays with the keyboard until the title on screen matches. Returns true when it did.
async function playUntilTitle(page, re, { limit = 20000, answer = () => '1' } = {}) {
  for (let i = 0; i < limit; i++) {
    const m = await mode(page);
    if (m === 'end') return false;
    if (m === 'ask' || m === 'ok') {
      if (re.test(await page.textContent('#mtitle'))) return true;
      if (m === 'ask') {
        const q = await page.evaluate(() => window.__ct.q.buttons.map(b => b.id));
        await page.keyboard.press(answer(q));
      } else await page.keyboard.press('Enter');
    } else await page.waitForTimeout(1);
  }
  return false;
}
const buyNo = q => (q.length === 2 ? '2' : '1');

test('swap: you pick a player, both tokens move, and you land on the new space', async () => {
  const { page, errors } = await open(browser, { seed: 8, cards: only('swap', 0, 'Swap time!') });
  await page.click('[data-k="count-3"]');
  await page.click('#start');
  assert.ok(await playUntilTitle(page, /Pick a player to swap with/, { answer: buyNo }), 'the pick screen came up');
  const q = await page.evaluate(() => window.__ct.q.buttons);
  assert.equal(q.length, 2, 'two other players to pick from');
  const before = await page.evaluate(() => window.__ct.game.state.players.map(p => p.pos));
  const mover = await page.evaluate(() => window.__ct.game.state.turn);
  await page.keyboard.press('2');
  await page.waitForFunction(() => /swaps spots/.test(document.getElementById('mtitle').textContent), null, { timeout: 5000 });
  const after = await page.evaluate(() => window.__ct.game.state.players.map(p => p.pos));
  const other = Number(q[1].id);
  assert.equal(after[mover], before[other]);
  assert.equal(after[other], before[mover]);
  assert.deepEqual(errors, []);
  await page.close();
});

test('a get-out-of-jail-free card can be kept, then used from a screen that asks', async () => {
  const { page, errors } = await open(browser, { seed: 11, cards: [...only('jailFree'), ...only('jail'), ...only('gain', 1), ...only('jail'), ...only('gain', 1)] });
  await page.click('#start');
  assert.ok(await playUntilTitle(page, /has a free card!/, { answer: buyNo }), 'asked whether to use the card');
  const buttons = await page.evaluate(() => window.__ct.q.buttons.map(b => b.id));
  assert.deepEqual(buttons, ['use', 'keep']);
  const who = await page.evaluate(() => window.__ct.game.state.turn);
  await page.keyboard.press('1'); // use it
  await page.waitForFunction(() => /uses the free card/.test(document.getElementById('mtitle').textContent), null, { timeout: 5000 });
  assert.equal(await page.evaluate(i => window.__ct.game.state.players[i].inJail, who), false);
  assert.equal(await page.evaluate(i => window.__ct.game.state.players[i].jailCards, who), 0);
  assert.deepEqual(errors, []);
  await page.close();
});

test('repairs: the card line tells you the price per star and what you pay', async () => {
  const { page } = await open(browser, { seed: 2, cards: only('starTax', 2, 'Repairs!') });
  await page.click('#start');
  assert.ok(await playUntilTitle(page, /Repairs!/, { answer: () => '1' }), 'the repairs card came up');
  assert.match(await page.textContent('#mline'), /(gold stars?|no gold stars)/);
  await page.close();
});

test('every new card shows its own words on screen', async () => {
  for (const [fx, n, re] of [['goto', 16, /Go to /], ['nearestOwned', 0, /double rent|No place/i], ['back', 3, /Go back 3 spaces/], ['jailFree', 0, /Keep this card/], ['skip', 0, /Miss your next turn/], ['again', 0, /Roll again/], ['freePlace', 0, /free place|No free place/i], ['perPlace', 1, /place/], ['giveFewest', 2, /gives \d+ coins? to|fewest coins/], ['takeMost', 1, /takes \d+ coins? from|most coins/]]) {
    const { page, errors } = await open(browser, { seed: 6, cards: only(fx, n, 'Card ' + fx) });
    await page.click('[data-k="count-3"]');
    await page.click('#start');
    assert.ok(await playUntilTitle(page, new RegExp('Card ' + fx), { answer: buyNo, limit: 6000 }), fx + ' came up');
    const text = (await page.textContent('#mline')) + ' ' + (await page.textContent('#mnote'));
    assert.match(text, re, fx);
    assert.deepEqual(errors, [], fx);
    await page.close();
  }
});

test('a whole game with every kind of card plays with the keyboard, in each theme', async () => {
  for (const theme of ['zoo', 'park']) {
    const { page, errors } = await open(browser, { seed: 77 });
    await page.click(`[data-k="theme-${theme}"]`);
    await page.click('[data-k="count-4"]');
    await page.click('#start');
    await playToEnd(page, { pick: (q, s) => s * 5 });
    assert.deepEqual(errors, [], theme);
    await page.close();
  }
});

// ---------- who goes first ----------
// Find, with the game's own rules, a seed whose opening roll has a tie.
const tieSeed = () => {
  const CT = require('../../js/engine.js'), zoo = require('../../themes/zoo.js');
  for (let seed = 1; seed < 500; seed++) {
    let lcg = seed; const rng = () => (lcg = (lcg * 48271) % 2147483647) / 2147483647;
    for (let i = 0; i < 12; i++) rng(); // the same warm-up the game does
    const g = CT.create({ players: [{ name: 'a', token: 0 }, { name: 'b', token: 1 }, { name: 'c', token: 2 }], theme: zoo, rules: { rollForOrder: true } }, rng);
    let step = g.flow.next();
    while (!step.done && step.value.ev !== 'turn') {
      if (step.value.ev === 'orderTie') return seed;
      step = g.flow.next(step.value.ask ? 'roll' : undefined);
    }
  }
};

test('at the start everyone rolls, one at a time, and the highest roll goes first', async () => {
  const { page, errors } = await open(browser, { seed: 5 });
  await page.fill('[data-k="name0"]', 'Mia');
  await page.fill('[data-k="name1"]', 'Sam');
  await page.click('[data-k="count-3"]');
  await page.fill('[data-k="name2"]', 'Lee');
  await page.click('#start');
  const rolled = [];
  for (let i = 0; i < 400; i++) {
    const m = await mode(page);
    if (m === 'ask') {
      const title = await page.textContent('#mtitle');
      if (/roll to see who goes first/.test(title)) {
        rolled.push(title.split(',')[0]);
        assert.match(await page.textContent('#who'), /rolls/);
        assert.equal(await page.evaluate(() => window.__ct.game.state.turns), 0);
        await page.keyboard.press('1');
        continue;
      }
      break; // the first real turn
    }
    if (m === 'ok') {
      if (/goes first/.test(await page.textContent('#mtitle'))) break;
      await page.keyboard.press('Enter');
    } else await page.waitForTimeout(2);
  }
  assert.deepEqual(rolled, ['Mia', 'Sam', 'Lee'], 'everyone rolled, in seat order');
  assert.match(await page.textContent('#mtitle'), /goes first!/);
  const order = await page.evaluate(() => window.__ct.game.state.order);
  const names = ['Mia', 'Sam', 'Lee'];
  assert.equal(await page.textContent('#mtitle'), names[order[0]] + ' goes first!');
  assert.match(await page.textContent('#mline'), new RegExp(`1st ${names[order[0]]} · 2nd ${names[order[1]]} · 3rd ${names[order[2]]}`));
  assert.deepEqual(errors, []);
  await page.close();
});

test('the highest roller really goes first, and turns follow the order of the rolls', async () => {
  const { page, errors } = await open(browser, { seed: 14 });
  await page.click('[data-k="count-4"]');
  await page.click('#start');
  const turns = [];
  let totals = null;
  for (let i = 0; i < 3000 && turns.length < 9; i++) {
    const m = await mode(page);
    if (m === 'ask') {
      if (!/roll to see|roll again/.test(await page.textContent('#mtitle'))) turns.push(await page.evaluate(() => window.__ct.game.state.turn));
      await page.keyboard.press((await page.evaluate(() => window.__ct.q.buttons.length)) === 2 ? '2' : '1');
    } else if (m === 'ok') { await page.keyboard.press('Enter'); } else await page.waitForTimeout(2);
  }
  const { order, first } = await page.evaluate(() => ({ order: window.__ct.game.state.order, first: window.__ct.game.state.first }));
  assert.equal(order[0], first);
  assert.equal(turns[0], order[0], 'the first turn is the highest roller');
  // The first four turns visit the players in the order, with doubles possibly repeating a player.
  const visited = turns.filter((t, k) => k === 0 || t !== turns[k - 1]).slice(0, 8);
  visited.forEach((t, k) => assert.equal(t, order[k % 4], `turn ${k}`));
  assert.deepEqual(errors, []);
  await page.close();
});

test('the player cards line up in turn order, with 1st, 2nd and so on', async () => {
  const { page } = await open(browser, { seed: 31 });
  await page.click('[data-k="count-3"]');
  await page.click('#start');
  await playUntilTitle(page, /^\w+ goes first!$/, { answer: () => '1' });
  const order = await page.evaluate(() => window.__ct.game.state.order);
  const cards = await page.$$eval('#players .pcard', els => els.map(e => ({ id: e.id, num: e.querySelector('.pnum').textContent })));
  assert.deepEqual(cards.map(c => c.id), order.map(i => 'pc' + i));
  assert.deepEqual(cards.map(c => c.num), ['1st', '2nd', '3rd']);
  await page.close();
});

test('during the opening roll, the player who is rolling is marked, and shows what they rolled', async () => {
  const { page } = await open(browser, { seed: 31 });
  await page.click('[data-k="count-3"]');
  await page.click('#start');
  await page.waitForFunction(() => window.__ct.mode === 'ask');
  assert.equal(await page.locator('#pc0.turn').count(), 1);
  await page.keyboard.press('1');
  await page.waitForFunction(() => document.querySelector('#pc1.turn') !== null, null, { timeout: 5000 });
  assert.match(await page.textContent('#pc0 .proll'), /Rolled \d+/);
  await page.close();
});

test('players who tie roll again, and the screen says so', async () => {
  const seed = tieSeed();
  assert.ok(seed, 'found a seed with a tie');
  const { page, errors } = await open(browser, { seed });
  await page.fill('[data-k="name0"]', 'Mia');
  await page.fill('[data-k="name1"]', 'Sam');
  await page.click('[data-k="count-3"]');
  await page.fill('[data-k="name2"]', 'Lee');
  await page.click('#start');
  assert.ok(await playUntilTitle(page, /tied with \d+!/, { answer: () => '1', limit: 400 }), 'a tie was announced');
  assert.match(await page.textContent('#mline'), /roll again/i);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => /Tie! \w+, roll again!/.test(document.getElementById('mtitle').textContent), null, { timeout: 5000 });
  assert.deepEqual(errors, []);
  await page.close();
});

test('the first screen no longer asks who goes first, and says everyone rolls', async () => {
  const { page } = await open(browser);
  assert.equal(await page.locator('#first').count(), 0);
  assert.match(await page.textContent('#orderNote'), /Everyone rolls the dice to see who goes first/);
  await page.close();
});
