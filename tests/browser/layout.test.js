const test = require('node:test');
const assert = require('node:assert/strict');
const { engine, launchOptions, open, mode } = require('./helpers');

let browser;
test.before(async () => { browser = await engine.launch(launchOptions); });
test.after(async () => { await browser.close(); });

const inView = (page, sel) => page.evaluate(s => {
  const e = document.querySelector(s); if (!e) return 'missing';
  const r = e.getBoundingClientRect();
  return r.top >= -1 && r.left >= -1 && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1 && r.width > 0 && r.height > 0;
}, sel);

for (const [width, height] of [[1280, 720], [1280, 800], [1024, 768], [1024, 600], [1440, 900]]) {
  test(`the first screen fits in ${width} x ${height}, with Let's go in view`, async () => {
    const { page, errors } = await open(browser, { width, height });
    for (const theme of ['zoo', 'space']) {
      await page.click(`[data-k="theme-${theme}"]`);
      await page.click('[data-k="count-4"]');
      assert.equal(await inView(page, '#start'), true, "Let's go button");
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert.ok(overflow <= 1, 'sideways scrolling ' + overflow);
    }
    assert.deepEqual(errors, []);
    await page.close();
  });

  test(`the board, buttons and players fit in ${width} x ${height}, in every theme`, async () => {
    for (const theme of ['zoo', 'candy', 'park', 'space']) {
      const { page, errors } = await open(browser, { width, height, seed: 12345 });
      await page.click(`[data-k="theme-${theme}"]`);
      await page.click('[data-k="count-4"]');
      await page.click('#start');
      let seen = new Set();
      for (let i = 0; i < 700; i++) {
        const m = await mode(page);
        if (m === 'end') break;
        if (m === 'ask' || m === 'ok') {
          // Everything the player must see or press is on the screen.
          seen.add(m);
          assert.equal(await inView(page, '#board'), true, 'board');
          assert.equal(await inView(page, '#choices .choice'), true, 'buttons');
          assert.equal(await inView(page, '#stage'), true, 'stage');
          assert.equal(await inView(page, '#pc3'), true, 'fourth player');
          const clip = await page.evaluate(() => {
            const st = document.querySelector('#stage').getBoundingClientRect();
            return [...document.querySelectorAll('#stage > *')].filter(e => { const r = e.getBoundingClientRect(); return r.height && (r.bottom > st.bottom + 2 || r.top < st.top - 2); }).map(e => e.id);
          });
          assert.deepEqual(clip, [], 'something sticks out of the middle');
          await page.keyboard.press(m === 'ok' ? 'Enter' : (i % 3 ? '1' : '2'));
        } else await page.waitForTimeout(3);
        if (i === 400) break;
      }
      assert.ok(seen.has('ask') && seen.has('ok'));
      assert.deepEqual(errors, [], theme);
      await page.close();
    }
  });
}

test('the winner screen fits in 1280 x 720 with four players and buttons in view', async () => {
  const { page } = await open(browser, { width: 1280, height: 720 });
  await page.click('[data-k="count-4"]');
  await page.click('#start');
  for (let i = 0; i < 6000; i++) {
    const m = await mode(page);
    if (m === 'end') break;
    if (m === 'ask') await page.keyboard.press('1'); else if (m === 'ok' || m === 'end-anim') await page.keyboard.press('Enter'); else await page.waitForTimeout(3);
  }
  assert.equal(await mode(page), 'end');
  assert.equal(await inView(page, '#again'), true);
  assert.equal(await inView(page, '#winner'), true);
  await page.close();
});

test('text is readable: the smallest text on a place card is at least 11 px at 1280 x 720', async () => {
  const { page } = await open(browser);
  await page.click('#start');
  const px = await page.evaluate(() => Math.min(...[...document.querySelectorAll('.cname, .csub')].map(e => parseFloat(getComputedStyle(e).fontSize))));
  assert.ok(px >= 11, 'font size ' + px);
  await page.close();
});

test('every token sits on the space it is on, and is small enough to read the space', async () => {
  const { page, errors } = await open(browser, { seed: 777 });
  await page.click('[data-k="count-4"]');
  await page.click('#start');
  let checked = 0;
  for (let i = 0; i < 600; i++) {
    const m = await mode(page);
    if (m === 'end') break;
    if (m === 'ask' || m === 'ok') {
      if (i % 7 === 0) {
        const bad = await page.evaluate(() => {
          const out = [];
          const cell = [...document.querySelectorAll('.cell')].reduce((a, c) => (a[c.dataset.i] = c.getBoundingClientRect(), a), {});
          for (const p of window.__ct.game.state.players) {
            const t = document.getElementById('tok' + p.i).getBoundingClientRect();
            const c = cell[p.pos], cx = t.left + t.width / 2, cy = t.top + t.height / 2;
            if (cx < c.left || cx > c.right || cy < c.top || cy > c.bottom) out.push(`token ${p.i} is not on space ${p.pos}`);
            if (t.width > c.width * 0.6) out.push(`token ${p.i} is too big (${t.width | 0} of ${c.width | 0})`);
          }
          return out;
        });
        assert.deepEqual(bad, []);
        checked++;
      }
      await page.keyboard.press(m === 'ok' ? 'Enter' : '1');
    } else await page.waitForTimeout(3);
  }
  assert.ok(checked > 20, 'checked ' + checked);
  assert.deepEqual(errors, []);
  await page.close();
});
