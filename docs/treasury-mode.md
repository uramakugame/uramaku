# Riot and the treasury

The host can combine Riot with Faction, Shiki and Seasons. The server tracks the current treasury, fixed total and wealth goal. The total includes starting coins. The goal depends on the starting player count and stays fixed after eliminations.

| Players | Base supply at 5 each | Base goal | Shiki supply at 7 each | Shiki goal |
| --- | ---: | ---: | ---: | ---: |
| 2 | 10 | 10 | 14 | 12 |
| 3 | 15 | 12 | 21 | 14 |
| 4 | 20 | 14 | 28 | 16 |
| 5 | 25 | 14 | 35 | 16 |
| 6 | 30 | 14 | 42 | 16 |

An agreed base supply of 6 or 7 per player changes only the total. The base game starts with 1 coin in each hand. Shiki gives each player 2 coins. With four players and Spring active, Shiki starts with 28 coins, 20 in the treasury after setup and 18 after first Income.

## Moving coins

- Income, Earn, Tax and Divine take only the available amount.
- Paid action and counter costs, Curse payments and remaining coins on elimination or forfeit return to the treasury.
- Intrigue concealment, Loot, Extort and Enforce transfer coins directly between players. Resolve a successful Extort against a target losing their final card before refunding the remainder.
- The treasury plus players’ coins must equal the original supply after every transition. Wealth victory can happen on another player’s turn or during Income. Outstanding challenge penalties still resolve. There is no forced Purge in Riot.

## Chaos

At zero treasury coins, skip Income, disable Tax (selecting a held Lord explains why it would yield zero) and retain Divine's inspection. Loot replaces Earn and takes 1 coin from a player who has coins, up to 2 in Winter. Overthrow replaces Purge and costs 5, or 4 in Fall. Neither can interrupt a pending decision, be challenged or be countered.

A single coin entering the treasury restores Order. If Fall Overthrow pays 4 into an empty treasury, Order returns before the target chooses the lost card. Finish the declared Overthrow at its paid price. The next player takes normal seasonal Income up to the available balance.

The saved fields `treasuryMode` and `riot` mean Riot enabled and Chaos active respectively. The [rules](game-rules.md) describe all other interactions.
