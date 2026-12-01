// Takes the pictures for the README into docs/screenshots. Needs Playwright and Chromium.
//   node tools/screenshots.js
const fs = require('node:fs');
const path = require('node:path');
const { engine, launchOptions, open, mode } = require('../tests/browser/helpers');
const out = path.join(__dirname, '..', 'docs', 'screenshots');

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await engine.launch(launchOptions);
  const shot = async (page, name) => page.screenshot({ path: path.join(out, name + '.png') });

  // Slow and real, so the screens look like what a player sees.
  let { page } = await open(browser, { fast: false, width: 1280, height: 720 });
  await page.click('[data-k="count-4"]');
  await page.waitForTimeout(300);
  await shot(page, 'setup');
  await page.close();

  for (const theme of ['zoo', 'candy', 'park', 'space']) {
    ({ page } = await open(browser, { fast: true, width: 1280, height: 720 }));
    await page.click(`[data-k="theme-${theme}"]`);
    await page.click('[data-k="count-4"]');
    await page.click('#start');
    // Play to a turn where a place is for sale, after some rent has been paid.
    let n = 0;
    for (let i = 0; i < 4000; i++) {
      const m = await mode(page);
      if (m === 'end') break;
      if (m === 'ask') {
        const q = await page.evaluate(() => window.__ct.q);
        const turns = await page.evaluate(() => window.__ct.game.state.turns);
        if (q.buttons.length === 2 && turns > 28) { await page.waitForTimeout(100); await page.evaluate(() => document.body.classList.remove('fast')); break; }
        await page.keyboard.press('1');
      } else if (m === 'ok') await page.keyboard.press('Enter');
      else await page.waitForTimeout(3);
      n++;
    }
    await page.waitForTimeout(400);
    await shot(page, 'board-' + theme);
    await page.close();
  }

  // The opening roll has picked the order.
  ({ page } = await open(browser, { fast: false, width: 1280, height: 720, seed: 5 }));
  await page.fill('[data-k="name0"]', 'Mia');
  await page.fill('[data-k="name1"]', 'Sam');
  await page.click('[data-k="count-3"]');
  await page.fill('[data-k="name2"]', 'Lee');
  await page.click('#start');
  for (let i = 0; i < 400; i++) {
    const m = await mode(page);
    if (m === 'ok' && /^\w+ goes first!$/.test(await page.textContent('#mtitle'))) break;
    if (m === 'ask') { await page.keyboard.press('1'); await page.waitForTimeout(250); } else if (m === 'ok') await page.keyboard.press('Enter'); else await page.waitForTimeout(50);
  }
  await page.waitForTimeout(600);
  await shot(page, 'turn-order');
  await page.close();

  // The Final lap banner, in a one lap game.
  ({ page } = await open(browser, { fast: false, width: 1280, height: 720, seed: 4, rules: { laps: 1, rollForOrder: false } }));
  await page.click('[data-k="theme-park"]');
  await page.click('#start');
  await page.waitForSelector('#banner:not([hidden])');
  await page.waitForTimeout(700);
  await shot(page, 'final-lap');
  await page.close();

  // Someone has just been sent to jail.
  ({ page } = await open(browser, { fast: true, width: 1280, height: 720, seed: 777 }));
  await page.click('[data-k="theme-space"]');
  await page.click('[data-k="count-4"]');
  await page.click('#start');
  for (let i = 0; i < 6000; i++) {
    const m = await mode(page);
    if (m === 'end') break;
    if (m === 'ok' && /goes to/.test(await page.textContent('#mtitle'))) break;
    if (m === 'ask') await page.keyboard.press('1'); else if (m === 'ok') await page.keyboard.press('Enter'); else await page.waitForTimeout(3);
  }
  await page.evaluate(() => document.body.classList.remove('fast'));
  await page.waitForTimeout(500);
  await shot(page, 'jail');
  await page.close();

  ({ page } = await open(browser, { fast: true, width: 1280, height: 720 }));
  await page.click('[data-k="theme-candy"]');
  await page.click('[data-k="count-3"]');
  await page.click('#start');
  for (let i = 0; i < 6000; i++) {
    const m = await mode(page);
    if (m === 'end') break;
    if (m === 'ask') await page.keyboard.press('1'); else if (m === 'ok' || m === 'end-anim') await page.keyboard.press('Enter'); else await page.waitForTimeout(3);
  }
  await page.evaluate(() => document.body.classList.remove('fast'));
  await page.waitForTimeout(2500);
  await shot(page, 'winner');
  await browser.close();
  console.log('Saved pictures in docs/screenshots');
})();
