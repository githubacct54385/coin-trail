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
    const { page, errors } = await open(browser);
    await setup(page, { theme, count });
    await page.click('#start');
    const steps = await playToEnd(page, { pick: (q, s) => s * 7 });
    assert.ok(steps > 50, 'a real game was played');
    assert.match(await page.textContent('#winner'), /wins|tie/);
    const turns = await page.evaluate(() => window.__ct.game.state.turns);
    assert.ok(turns > 30 && turns < 160, 'turns ' + turns);
    assert.deepEqual(errors, []);
    await page.close();
  });
}

test('the board shows the theme names, and the other themes do not leak in', async () => {
  const { page, errors } = await open(browser);
  await setup(page, { theme: 'candy' });
  await page.click('#start');
  assert.equal(await page.textContent('#cell4 .cname'), 'Cocoa Shop');
  assert.equal(await page.textContent('#cell0 .cname'), 'Sugar Gate');
  assert.equal(await page.locator('.cell').count(), 20);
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
    const { page, errors } = await open(browser);
    await setup(page, { count: 2, laps });
    assert.equal(await page.textContent('#laps'), String(laps));
    await page.click('#start');
    await playToEnd(page, { pick: () => 0 });
    lens[laps] = await page.evaluate(() => window.__ct.game.state.turns);
    assert.deepEqual(errors, []);
    await page.close();
  }
  assert.ok(lens[1] < lens[4] / 2, JSON.stringify(lens));
});

test('names and tokens are used, and two players cannot share a token', async () => {
  const { page } = await open(browser);
  await page.fill('[data-k="name0"]', 'Mia');
  await page.fill('[data-k="name1"]', 'Sam');
  assert.equal(await page.locator('[data-k="tok1-0"]').isDisabled(), true, 'the lion is taken');
  await page.click('[data-k="tok0-5"]');
  assert.equal(await page.locator('[data-k="tok1-5"]').isDisabled(), true);
  await page.selectOption('#first', '1');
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
  const { page } = await open(browser);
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
  const { page } = await open(browser);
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
  const { page } = await open(browser);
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

test('the die lands on the number that was rolled, for all six faces', async () => {
  const { page, errors } = await open(browser);
  await page.click('#start');
  const seen = new Set();
  for (let i = 0; i < 3000 && seen.size < 6; i++) {
    const m = await mode(page);
    if (m === 'end') break;
    if (m === 'ask' || m === 'ok') {
      // Work out which face of the cube points at the player, from the cube's real turn.
      const shown = await page.evaluate(() => {
        const value = document.getElementById('diewrap').dataset.value;
        if (!value) return null;
        const die = new DOMMatrix(getComputedStyle(document.getElementById('die')).transform);
        let best = null;
        for (const f of document.querySelectorAll('#die .face')) {
          const m = die.multiply(new DOMMatrix(getComputedStyle(f).transform));
          if (!best || m.m33 > best.z) best = { z: m.m33, n: f.className.match(/f(\d)/)[1], pips: f.querySelectorAll('.pip').length };
        }
        return { value, front: best.n, pips: best.pips };
      });
      if (shown) {
        assert.equal(shown.front, shown.value, 'the front face is the rolled number');
        assert.equal(String(shown.pips), shown.value, 'the front face has that many dots');
        seen.add(shown.value);
      }
      await page.keyboard.press(m === 'ok' ? 'Enter' : '1');
    } else await page.waitForTimeout(3);
  }
  assert.equal(seen.size, 6, 'saw faces ' + [...seen]);
  assert.deepEqual(errors, []);
  await page.close();
});

test('the die has an animation when sound and motion are on (not in fast tests)', async () => {
  const { page } = await open(browser, { fast: false });
  await page.click('#start');
  await page.waitForFunction(() => window.__ct.mode === 'ask');
  await page.keyboard.press('Space');
  await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => document.getElementById('diewrap').classList.contains('rolling')), true);
  assert.match(await page.evaluate(() => document.getElementById('die').style.transition), /transform/);
  await page.waitForFunction(() => document.getElementById('diewrap').dataset.value !== '', null, { timeout: 5000 });
  await page.close();
});
