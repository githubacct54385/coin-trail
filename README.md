# Coin Trail

[![test](https://img.shields.io/github/check-runs/githubacct54385/coin-trail/main?nameFilter=test&label=test)](https://github.com/githubacct54385/coin-trail/actions/workflows/test.yml?query=branch%3Amain)
[![webkit](https://img.shields.io/github/check-runs/githubacct54385/coin-trail/main?nameFilter=webkit&label=webkit)](https://github.com/githubacct54385/coin-trail/actions/workflows/test.yml?query=branch%3Amain)
[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

A short family board game that runs in a web browser. Two to four players take turns on one computer. Roll the dice, move around the board, buy places, collect rent from the other players, and try not to land in jail. The richest player wins. A game takes about 30 minutes with four players, and about 15 with two. A banner tells you whose turn it is, and when it is the final lap.

It was made for playing with young children (6 and up): short words, lots of pictures, big buttons, and a button that reads the screen aloud.

Pick a theme when you start. The rules are the same, but the names, pictures, colors and sounds change.

| Zoo | Candy Town |
| --- | --- |
| ![The Zoo board in green with animal places](docs/screenshots/board-zoo.png) | ![The Candy Town board in pink with sweet shops](docs/screenshots/board-candy.png) |
| **Fun Park** | **Space** |
| ![The Fun Park board in blue with rides](docs/screenshots/board-park.png) | ![The Space board in dark blue with planets](docs/screenshots/board-space.png) |

| Set up the game | Go to jail! |
| --- | --- |
| ![The first screen with theme, players, names and tokens](docs/screenshots/setup.png) | ![A player has gone to jail. The jail is in the top right corner of the board and the player card shows the tries.](docs/screenshots/jail.png) |
| **Everyone rolls to see who goes first** | |
| ![After everyone rolled, the highest roller goes first and the cards show 1st, 2nd and 3rd](docs/screenshots/turn-order.png) | |
| **The last lap** | **Count the coins at the end** |
| ![A big Final lap banner over the Fun Park board](docs/screenshots/final-lap.png) | ![The winner screen with each player's coins and places](docs/screenshots/winner.png) |

Emoji pictures look a little different from one computer to another.

## What you need

- A current web browser. The automated tests use Chromium, the engine inside Chrome and Edge. **Safari and Firefox have not been fully tested yet.**
- A keyboard. A mouse or trackpad works too.
- A window of at least 1024 × 600. 1280 × 720 or bigger is best.
- 2 to 4 players. There are no computer players and no online play.
- Sound is optional. Read aloud uses the voice built into your browser.

You do not need to install anything or make an account.

## How to play it

### Option 1: play in your browser

**[Play Coin Trail](https://githubacct54385.github.io/coin-trail/)**

That is the latest version from the `main` branch. Nothing to install.

### Option 2: download it and play without the internet

1. Open the **Releases** page of this repository and download `coin-trail.zip`.
2. Unzip it. On a Mac, double-click the ZIP file.
3. Open the `coin-trail` folder and double-click `index.html`.

Keep the files together: `index.html` needs the `css`, `js` and `themes` folders beside it. Or run `node tools/build.js` and send `dist/coin-trail.html` (one file) to someone.

### The rules in one minute

- At the start, **everyone rolls**. The highest roll goes first, and play follows the order of the rolls.
- Roll the two dice and move that many spaces. **Doubles** (both dice the same) give you another roll, but **3 doubles in a row** send you to jail.
- Land on a place nobody owns? You can **buy** it.
- Land on a place someone owns? Pay them **rent**.
- Own **both places of a pair**? Rent is **double**. Add a **gold star** and it doubles again.
- **Surprise** spaces give you a card. There are 35 different ones: get or pay coins, go to a space, swap spots with a player, pay **repairs for every gold star you own**, keep a get-out-of-jail-free card, roll again, miss a turn, and more. Some cards, and one corner of the board, send you to **jail**.
- In jail you cannot collect rent. Roll **doubles** on one of your 3 tries to get out. If you miss all 3, pay 3 coins.
- Pass **Start** to get coins. The player with the fewest coins gets a bonus.
- Nobody goes out. If you cannot pay, pay what you have.
- A **Final lap!** banner tells everyone when the last lap starts.
- After everyone has gone around **5 times** (you can change this), the most coins plus places wins.

The full rules are in [docs/rules.md](docs/rules.md).

### Keys

| Key | What it does |
| --- | --- |
| Space or Enter | Roll the dice, say OK, or pick the chosen button |
| 1, 2, 3 … | Pick a button by its number |
| Arrow keys | Move between buttons |
| R | Read the screen aloud (press again to stop) |
| M | All sound on or off |
| N | Music on or off |
| Esc | Pause, with a how-to-play page |

On the first screen you can pick the theme, 2 to 4 players, names and tokens, who goes first, how many laps, **Quick** or **Calm** turns, and whether to read every message aloud. In Quick turns, messages close by themselves after a few seconds. In Calm turns, every message waits for OK.

## Privacy

The game has no accounts, ads or tracking, and it sends nothing over the internet. It does not save your game: closing or reloading the page ends it. If you play through the web link, GitHub hosts the page and has its own rules about visitor data.

## Work on the game

See [CONTRIBUTING.md](CONTRIBUTING.md) for setup, tests, the simulator and how to send a change.

## License

[MIT](LICENSE). See [CREDITS.md](CREDITS.md). The name is a working title; see [docs/name-check.md](docs/name-check.md).
