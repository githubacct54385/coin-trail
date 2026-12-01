# Changelog

## Unreleased

Nothing yet.

## 0.1.0 (2026-12-01)

The first release. See [the release notes](docs/release-notes/v0.1.0.md) for the whole picture.

- Who goes first: at the start every player rolls the two dice. The highest roll goes first, and play follows the order of the rolls. Ties roll again. The first screen no longer has a "who goes first" choice. The player cards show 1st, 2nd, 3rd and 4th.
- Tests can skip the opening roll with `window.CT_RULES = { rollForOrder: false }` and pick the first player with `window.CT_FIRST`.
- 15 new kinds of surprise card in every theme (35 cards each): repairs (pay for each gold star), a bonus for each place, go to a named space, visit a busy place for double rent, go back, a keepable get-out-of-jail-free card, swap spots, be kind to the player with the fewest coins, take a coin from the richest, miss a turn, roll again, and a free place.
- `window.CT_CARDS` lets tests draw exact cards. `seatBonus` is a new rule (off) that gives later players extra starting coins. The simulator now shows wins by turn order.
- Doubles: roll doubles and roll again. Three doubles in a row send you to jail. (Doubles in jail still just free you.)
- A banner at each change of turn, such as "Mia's turn", and a "Final lap!" banner when the first player starts the last lap.
- Tests can set rules and a seed with `window.CT_RULES` and `window.CT_SEED`.
- A link in the README to play the latest version in a browser, and a release workflow that attaches `coin-trail.zip` to a release when a version tag is pushed.
- Jail: a jail corner, a go-to-jail corner on the opposite side, and two surprise cards that send you there. No rent while the owner is in jail. 3 tries to roll doubles, then pay a 3 coin fine.
- Two dice instead of one.
- A bigger board: 32 spaces and 16 places in 8 pairs. Games are longer: 5 laps by default, about 30 minutes for 4 players.
- New music with chords, bass, melody and drums for each theme, and new sounds for landing on places, gifts, tolls, Start, jail and rest stops.
- The spinner is now a single six-sided die that tumbles and lands on the number. The rules are the same.

And from the very first builds:

- Four themes: Zoo, Candy Town, Fun Park and Space.
- 2 to 4 players on one computer. Laps around the board can be changed.
- Read aloud, sound effects, music and mute. Keyboard and mouse.
- Rules tests, a simulator, and browser tests.
