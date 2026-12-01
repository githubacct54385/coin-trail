# Working on Coin Trail

## Run it

There is no build step. Open `index.html` in a browser, change a file, and reload the page.

## Where things are

| Path | What is in it |
| --- | --- |
| `js/engine.js` | The rules: board, money, rent, stars, jail, cards, ending. No screen code. |
| `js/ui.js` | Screens, board, rolling dice, messages and keys |
| `js/sound.js` | Sound effects, the music player and Read aloud |
| `themes/*.js` | One data file for each theme: names, pictures, colors, 20 cards, sound effects and a tune |
| `css/style.css` | Looks and layout |
| `docs/rules.md` | The rules in plain words |
| `tests/rules/` | Rule checks that run in Node |
| `tests/browser/` | Full games played in a real browser |
| `tools/simulate.js` | Plays thousands of games and prints how long and how fair they are |
| `tools/build.js` | Makes a single HTML file of the whole game (optional) |
| `tools/screenshots.js` | Takes the pictures for the README |

The engine is a generator. Each time it needs a player, it yields an item with an `ask`; the screen sends the answer back with `flow.next(id)`. Items without an `ask` are news (a move, a payment, a card). That is why the tests can play thousands of games without a screen.

### Making a new theme

1. Copy `themes/zoo.js` to a new file and change the `id`, names, pictures and colors.
2. Keep exactly **32 spaces** (space 8 is the jail and space 24 sends you to jail), **6 tokens**, **8 pair colors**, **20 cards in the same order of effects** (`fx` and `n`) and a `sound.music` tune. Only the `emoji` and `text` of a card change. Tests check this.
3. Use short words (9 letters or fewer).
4. Add a `<script>` line in `index.html`, add the id to `THEME_ORDER` in `js/ui.js` and to `THEMES` in `tests/rules/helpers.js`.

## Set up the tests

You need [Node.js](https://nodejs.org) 22 or newer.

```sh
npm install
npx playwright install chromium
npm test
```

`npm install` creates `package-lock.json`. Commit that file.

| Command | What it checks | Rough time |
| --- | --- | --- |
| `npm run test:rules` | Board and theme data, every rule, thousands of simulated turns, length and fairness | Under a minute |
| `GAMES=3000 npm run test:rules` | The same with more games. Run before a release. | About a minute |
| `npm run test:browser` | Whole games by keyboard in every theme, keys, pause, Read aloud, layout in four window sizes | A few minutes |
| `npm run simulate` | Not pass or fail. Prints turns, estimated minutes, win shares and more. | Under a minute |

To try the Safari engine: `npx playwright install webkit`, then `BROWSER=webkit npm run test:browser`. Passing that is a good sign, but it is not the same as testing Safari on a Mac.

A failing rules test prints a `seed` number. The same seed plays the same game again, as long as the rules have not changed.

## Balance

All numbers are at the top of `js/engine.js` (`DEFAULT_RULES` and `BOARD`). `npm run simulate` plays 5,000 games per row for 2, 3 and 4 players with three pretend play styles, and prints:

- **turns** and **minutes**: the minutes use a guess of 13 seconds per turn
- **wins by turn order**: the first player to the last. Expect a small first-player edge (about 28% for first and 21% for last with 4 players) because the first player reaches the places first. The opening roll decides who gets that edge. `seatBonus` in `DEFAULT_RULES` gives later players extra starting coins (by turn order) if you want to even it out.
- **half-way leader wins**: how often the player ahead at half time wins. About 70% is expected in a short game; much higher means a runaway.
- **rent short**: how often a player could not pay all of a rent

Before you change a number, run `npm run simulate` and keep the output. After the change, run it again, and put both in your pull request. The tests in `tests/rules/balance.test.js` keep a 4-player game at about 100 turns, and keep wins fair across seats.

## Before you send a change

1. If you changed a rule, add or change a test for it, and update `docs/rules.md`.
2. Run `npm test`.
3. If money changed, run `npm run simulate` before and after.
4. Play a few turns by hand. Tests cannot tell you whether something is fun or clear.
5. Add a line to `CHANGELOG.md`.

## House rules for content

- Use your own words and pictures. Do not copy names, cards, art, music or text from other games, shows or books. A test looks for a few well-known phrases.
- The game is for young children. Keep words short and stories kind.
- No ads, tracking, accounts or loading things from other websites. A test fails if the game asks the internet for anything.
- Never put a real child's name, photo, voice or saved game in the repository, including in tests, screenshots and issues.

## The checks on GitHub

`.github/workflows/test.yml` runs on each pull request and each push to `main`. It has two jobs, because a screen that works in one browser engine can break in another.

| | `test` | `webkit` |
| --- | --- | --- |
| Purpose | The main check | An extra check for Safari-related problems |
| Rules tests | Yes | No |
| Browser tests | Chromium, the base for Chrome and Edge | WebKit, the base for Safari |
| If it fails | The whole run fails | The job fails, but does not fail the whole run |

The `webkit` job has `continue-on-error: true`, so it works as a warning. It can still show a red X, so **check both jobs**.

WebKit on GitHub's Linux machine is not the same as Safari on a Mac. The checks cannot tell whether the game sounds good, looks right or is fun. Play it yourself too.

## Publishing

For the repository owner.

**Web link.** In the repository, go to **Settings → Pages** and set **Source** to **GitHub Actions**. The **Publish web link** workflow (`.github/workflows/pages.yml`) then runs on each push to `main`, or by hand from **Actions → Publish web link → Run workflow**. The link is `https://githubacct54385.github.io/coin-trail/`, and it is the link in the README. It copies `index.html`, `css`, `js`, `themes` and `LICENSE` and nothing else.

**ZIP release.** Set the version in `package.json` (for example `0.2.0`), move the `Unreleased` lines in `CHANGELOG.md` under a new version heading, and write the release notes in `docs/release-notes/v0.2.0.md` (copy the last one and change it: what the game is, how to play it, what is new, what to know, what is missing). A test fails if the notes file for the version in `package.json` is missing. Merge. Then push a matching tag:

```sh
git tag v0.1.0
git push origin v0.1.0
```

`.github/workflows/release.yml` checks that the tag matches `package.json`, runs the tests, builds `coin-trail.zip` and the one-file `coin-trail.html`, and creates a release with both attached. The release page starts with your notes file, followed by the list of changes GitHub makes. The README's "download it" steps use the zip.

If the release step fails, fix the problem, then delete the tag and push it again (`git push --delete origin v0.2.0`, `git tag -d v0.2.0`, then tag and push again), or use **Re-run failed jobs** on the failed run if the failure was a flaky check.

**Protect `main`.** In **Settings → Rules → Rulesets** (or **Branches → Add rule**) for `main`: require a pull request before merging, require the **test** status check to pass, and block force pushes. Do not require `webkit`: it is a warning light.
