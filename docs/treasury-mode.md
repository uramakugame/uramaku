# Riot and the treasury

The host can combine Riot with Factions, Shiki and Seasons. The server tracks the current treasury, fixed total and wealth goal. The total includes starting coins. The goal depends on the starting hand size and player count. It stays fixed after influence losses and eliminations.

| Players | 2 influences, 5 each | Wealth goal | 3 influences, 7 each | Wealth goal |
| --- | ---: | ---: | ---: | ---: |
| 2 | 10 | 10 | 14 | 12 |
| 3 | 15 | 12 | 21 | 14 |
| 4 | 20 | 14 | 28 | 16 |
| 5 | 25 | 14 | 35 | 16 |
| 6 | 30 | 14 | 42 | 16 |

With two starting influences, each player starts with 1 coin. The host can select a supply of 5, 6 or 7 per player (default 5). With three starting influences, each player starts with 2 coins and the choices are 7, 8 or 9 (default 7). The table shows both defaults. Switching hand size resets the supply. Changing Seasons, the character selection or the supply leaves starting coins and wealth goals unchanged.

Two players with two influences and the default supply have 10 coins in play. Holding all 10 wins by wealth in Classic or Shiki. With Seasons on, Spring Income gives the first player 2 coins after the deal, bringing that player to 3.

With four players, three influences and Spring active, Shiki starts with 28 coins at the default supply, 20 in the treasury after setup and 18 after first Income. At 9 per player the same game has 36 coins total, 28 after setup and 26 after first Income.

## Moving coins

- Income, Earn, Tax and Divine take only the available amount.
- Paid action and counter costs, Curse payments and remaining coins on elimination or forfeit return to the treasury.
- Intrigue concealment, Loot, Extort and Enforce transfer coins directly between players. Resolve a successful Extort against a target losing their final card before refunding the remainder.
- The treasury plus players’ coins must equal the original supply after every transition. Wealth victory can happen on another player’s turn or during Income. Outstanding challenge penalties still resolve. There is no forced Purge in Riot.

## Riot begins

At zero treasury coins, skip Income, disable Tax (selecting a held Lord explains why it would yield zero) and retain Divine's inspection. Loot replaces Earn and takes 1 coin from a player who has coins, up to 2 in Winter. Overthrow replaces Purge and costs 5, or 4 in Fall. Neither can interrupt a pending decision, be challenged or be countered.

A single coin entering the treasury restores Order. If Fall Overthrow pays 4 into an empty treasury, Order returns before the target chooses the lost card. Finish the declared Overthrow at its paid price. The next player takes normal seasonal Income up to the available balance.

A match already underway keeps its original supply, starting coins and wealth goal when the server restarts. When an older lobby or rematch has a supply outside the allowed range for its hand size, the server restores the default for that size.

The `treasuryMode` field records whether the host enabled Riot Mode. The `riot` field indicates that the treasury is empty and Riot is active. The [rules](game-rules.md) describe all other interactions.
