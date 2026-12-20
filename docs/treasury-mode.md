# Riot and the treasury

The host can combine Riot with Factions, Shiki and Seasons. The server tracks the current treasury, fixed total and wealth goal. The total includes starting coins. The goal depends on the starting player count and stays fixed after eliminations.

| Players | Classic supply at 5 each | Classic goal | Shiki supply at 7 each | Shiki goal |
| --- | ---: | ---: | ---: | ---: |
| 2 | 10 | 10 | 14 | 12 |
| 3 | 15 | 12 | 21 | 14 |
| 4 | 20 | 14 | 28 | 16 |
| 5 | 25 | 14 | 35 | 16 |
| 6 | 30 | 14 | 42 | 16 |

Classic allows 5, 6 or 7 coins per player (default 5). Shiki allows 5–9 (default 7). The table shows both defaults. Changing the supply changes only the total. Starting coins and wealth goals stay the same. Switching decks resets the supply to that deck’s default.

With 2 players and 5 coins each in Shiki, all 10 coins together fall short of the wealth goal of 12. The only way to win is by elimination. With 6 each, a player needs all 12 coins to win by wealth.

Classic starts with 1 coin per player and Shiki with 2. With four players and Spring active, Shiki starts with 28 coins at the default supply, 20 in the treasury after setup and 18 after first Income. At 9 per player the same game has 36 coins total, 28 after setup and 26 after first Income.

## Moving coins

- Income, Earn, Tax and Divine take only the available amount.
- Paid action and counter costs, Curse payments and remaining coins on elimination or forfeit return to the treasury.
- Intrigue concealment, Loot, Extort and Enforce transfer coins directly between players. Resolve a successful Extort against a target losing their final card before refunding the remainder.
- The treasury plus players’ coins must equal the original supply after every transition. Wealth victory can happen on another player’s turn or during Income. Outstanding challenge penalties still resolve. There is no forced Purge in Riot.

## Chaos

At zero treasury coins, skip Income, disable Tax (selecting a held Lord explains why it would yield zero) and retain Divine's inspection. Loot replaces Earn and takes 1 coin from a player who has coins, up to 2 in Winter. Overthrow replaces Purge and costs 5, or 4 in Fall. Neither can interrupt a pending decision, be challenged or be countered.

A single coin entering the treasury restores Order. If Fall Overthrow pays 4 into an empty treasury, Order returns before the target chooses the lost card. Finish the declared Overthrow at its paid price. The next player takes normal seasonal Income up to the available balance.

The saved fields `treasuryMode` and `riot` mean Riot enabled and Chaos active respectively. The [rules](game-rules.md) describe all other interactions.
