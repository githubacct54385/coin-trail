const path = require('node:path');
const { pathToFileURL } = require('node:url');
const playwright = require('playwright');

// BROWSER=webkit runs the same tests with the engine that Safari is built on.
const engine = playwright[process.env.BROWSER || 'chromium'];
const launchOptions = process.env.PW_EXECUTABLE ? { executablePath: process.env.PW_EXECUTABLE } : {};

const GAME = pathToFileURL(path.join(__dirname, '..', '..', 'index.html')).href;

// Opens the game from the file, the same way a player does. fast skips the waiting and animation.
// auto is how long, in milliseconds, a message waits before it closes by itself in a fast test.
async function open(browser, { width = 1280, height = 720, fast = true, auto = null, query = '', seed = null, rules = null, cards = null, first = null } = {}) {
  const page = await browser.newPage({ viewport: { width, height } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  page.on('request', r => /^https?:/.test(r.url()) && errors.push('the game asked the internet for ' + r.url()));
  await page.addInitScript(([f, a]) => { window.CT_FAST = f; if (a != null) window.CT_AUTO = a; }, [fast, auto]);
  if (cards) await page.addInitScript(c => { window.CT_CARDS = c; }, cards);
  if (first != null) await page.addInitScript(f => { window.CT_FIRST = f; }, first);
  if (rules) await page.addInitScript(r => { window.CT_RULES = r; }, rules);
  // A seed makes the dice, the cards and the first player the same every time.
  if (seed != null) await page.addInitScript(sd => { window.CT_SEED = sd; }, seed);
  await page.goto(GAME + query);
  return { page, errors };
}

const mode = page => page.evaluate(() => window.__ct.mode);

// Plays with the keyboard only until the winner screen shows. pick(question, step) chooses a button number.
async function playToEnd(page, { pick = () => 0, limit = 6000 } = {}) {
  let steps = 0;
  for (;;) {
    const m = await mode(page);
    if (m === 'end') return steps;
    if (++steps > limit) throw new Error('the game never ended');
    if (m === 'ask') {
      const q = await page.evaluate(() => window.__ct.q);
      const open = q.buttons.map((b, i) => ({ ...b, i })).filter(b => !b.off);
      const want = open[pick(q, steps) % open.length];
      await page.keyboard.press(String(want.i + 1));
    } else if (m === 'ok') {
      await page.keyboard.press('Enter');
    } else if (m === 'end-anim') {
      await page.keyboard.press('Enter');
      await page.waitForTimeout(20);
    } else {
      await page.waitForTimeout(5);
    }
  }
}

module.exports = { engine, launchOptions, open, mode, playToEnd, GAME };
