# Coin Trail rules

Coin Trail is a short game for 2 to 4 players on one computer. You move around a small board, buy places, collect rent, and try to be the richest.

## The board

There are **20 spaces** in a ring. Every space does something.

| Space | How many | What happens |
| --- | --- | --- |
| **Start** | 1 | Everyone starts here. Landing here gives 1 coin. |
| **Place** | 10 | Buy it, or pay rent to its owner. |
| **Surprise** | 4 | Take a card. |
| **Free coins** | 2 | Get 2 coins, or 1 coin. |
| **Pay the bank** | 2 | Pay 2 coins, or 1 coin. |
| **Free star** | 1 | A gold star for one of your places. With no place, get 2 coins. |

The 10 places come in **5 pairs**. A pair is two places with the same colored stripe.

| Pair | Cost | Rent |
| --- | --- | --- |
| 1 | 2 and 2 | 1 and 1 |
| 2 | 3 and 4 | 1 and 2 |
| 3 | 4 and 4 | 2 and 2 |
| 4 | 5 and 5 | 2 and 3 |
| 5 | 6 and 6 | 3 and 3 |

## Your turn

1. **Spin** the wheel (1 to 6) and move that many spaces.
2. Do what the space says.

### Places

- **Nobody owns it:** you may buy it for its price. You can say no.
- **You own it:** you may add a **gold star** for half the price (rounded up). A star doubles the rent.
- **Someone else owns it:** you pay them the rent.

### Rent

- Owning **both places of a pair** doubles the rent.
- A **gold star** doubles the rent again.
- So rent is the base rent, times 2 for a pair, times 2 for a star.

### Nobody is out

If you cannot pay, you **pay what you have** and keep playing. Coins never go below 0.

### Start

Each time you **pass or land on Start** you get **3 coins**. The player with the **fewest coins** gets **3 more**. If everyone has the same number of coins, nobody gets the extra bonus.

### Surprise cards

Each theme has 18 cards with their own pictures and words. The effects are the same in every theme:

| Effect | Cards |
| --- | --- |
| Get coins (1 to 3) | 5 |
| Pay the bank (1 to 2) | 4 |
| Every other player pays you 1 coin | 2 |
| You pay every other player 1 coin | 2 |
| Go ahead 2, 3 or 4 spaces and do what that space says | 3 |
| Go to Start (and get the Start coins) | 1 |
| A free gold star | 1 |

## The end

The game ends when **every player has gone around the board 4 times**. This is the *laps* choice on the first screen (1 to 12). The game stops at the end of a round, so everyone has the same number of turns.

Count: **your coins, plus the price of each place you own, plus the price of each gold star you added.** The highest total wins. If two players tie, they share the win.

## What is not in version 1

Saving games, computer players, online play, trading, auctions and borrowing.

## The numbers

All the numbers are at the top of `js/engine.js` (`DEFAULT_RULES` and `BOARD`). Run `npm run simulate` to see how long games take and how fair they are. See [CONTRIBUTING.md](../CONTRIBUTING.md#balance).

| Number | Value |
| --- | --- |
| Starting coins | 20 |
| Laps | 4 |
| Coins for Start | 3 |
| Catch-up bonus | 3 |
| Star price | half of the place price |
