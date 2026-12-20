# Rules for online play

The [tabletop comparison](tabletop-parity.md) records the printed sources, changes and online decisions. `shared/game.js` is authoritative for multiplayer, tutorials and the guided match. The browser receives legal roles, the current season, costs and other values with each room snapshot.

## Setup

| Setting | Classic | Shiki with 2 influences | Shiki with 3 influences (default) |
| --- | --- | --- | --- |
| Players | 2–6 | 2–6 | 2–6 |
| Characters, 3 copies each | 6 | 6 or 8 | 8 |
| Starting influences | 2 | 2 | 3 |
| Starting coins | 1 | 1 | 2 |
| Riot supply per player, including starting coins | **5**, 6 or 7 | **5**, 6 or 7 | **7**, 8 or 9 |
| Riot wealth goal for 2 / 3 / 4–6 starting players | 10 / 12 / 14 | 10 / 12 / 14 | 12 / 14 / 16 |

Classic mixes the cards into one deck. In the Shiki lobby, choose three influences to include all eight characters. Choose two to keep all eight or exclude one pair. The pairs are Lord and Courtesan, Shrine Maiden and Abbot, Swordsman and Assassin, and Magistrate and Kingpin. Selecting another pair restores the previous one. Each included role has three copies and can be claimed, even as a bluff. Roles outside the cast have neither an action nor a counter. Factions and Riot work with either deck. Selecting Shiki turns on Seasons. The host can turn it off. Changing the starting hand resets the Riot supply to the default shown in bold. The choice of Seasons and characters leaves the starting economy unchanged.

## Turns and claims

1. Randomize the seats once. Deal one card per player per pass. Begin with the first seat, collect Income and take one action. Continue clockwise past eliminated seats. Each wrap starts a new round.
2. Normally Income gives 1 coin. Earn adds 1. Purge costs 7 and removes one influence. General actions cannot be challenged or countered. At 10 or more coins after Income the only action outside Riot is Purge.
3. Pay declaration costs immediately, even when bluffing. Other active players may challenge. The first accepted challenge settles the claim. Passing, or running out the optional timer, closes that player's opportunity. The default is 15 seconds, adjustable from 10 to 60 or untimed.
4. A false claimant loses an influence. Cancel a false action. A false counter lets the original action proceed. A truthful claimant proves the role, draws a replacement, then puts the proved card into the reusable discard. The challenger loses an influence. If the last opponent challenges with just one influence left and loses, show the proved role, reveal the lost influence and announce the winner. Skip the replacement draw.
5. Only the target can counter. With a legal counter available, **Counter** closes the original challenge for everyone immediately and opens the usual choice of a role or **Allow action**. The first valid challenge or shortcut the server receives wins. **Pass** leaves other players free to challenge and preserves the normal counter choice if the action stands. Challenging the action forfeits that choice. Highlighting is private and shows held, affordable roles. You may also bluff. Declaring a counter opens a separate challenge window.
6. Reveal lost influences permanently. Select which cards to lose unless every remaining card is owed. A three-card hand losing two can choose both. On elimination resolve any owed Extort before returning remaining coins. The last player with influence wins.

## Characters

| Faction | Role | Action | Counter |
| --- | --- | --- | --- |
| Order | Lord | Tax collects 2 from the treasury. | Authority blocks Intrigue. |
| Veil | Courtesan | Intrigue makes the target privately show each held card or pay the investigator 1 per card concealed. | Gossip blocks Intrigue. Each participant chooses 1 surviving card to show the other in private. No payment. |
| Order | Shrine Maiden | Divine takes 1 coin, inspects the top influence privately and returns it. | Purify blocks Curse. |
| Veil | Abbot | Curse targets a player with at least 5 coins. They pay 2 to the treasury or lose 1 influence. | Renounce blocks Curse. Publicly discard a hidden card of your choice and replace it. |
| Order | Swordsman | Contract costs 5 and removes 1 influence. It cannot be countered. | Retaliate costs 5, blocks Assassinate and removes 1 attacker influence. |
| Veil | Assassin | Assassinate costs 3 and removes 1 influence. | False Trail blocks Assassinate. |
| Order | Magistrate | Summon draws 1 privately. Discard the draw or replace a held card. | Enforce blocks Extort. The attacker chooses to pay the Magistrate 2 or lose 1 influence. Short funds force the loss. |
| Veil | Kingpin | Extort takes up to 2 coins from an opponent with coins. | Intimidate blocks Extort. |

The Shrine Maiden and Abbot belong to Shiki. Gossip choices use the surviving hands after proof replacement and challenge losses. Private information can be discussed. A private reveal never removes an influence from play or lets a player show it to the table.

**Return influences** ends the private look. The next turn and its Income wait for the investigator after Intrigue or for both players after Gossip. A block or full concealment skips this step. A connected player can take as long as needed. If a viewer disconnects while another human player is present, the server returns their influences after 30 seconds unless they reconnect.

## Faction

The two piles contain 9 cards each in the base game or 12 each with the full expansion. Each player chooses Order or Veil for one card in clockwise seat order, repeating from the first seat for every pass. Backs are visible. Bluff any role included in play.

Choose the deck for each later draw or inspection, including replacements. Return reusable discards to the correct faction. If one draw pile is empty, use the other. When both run out, shuffle each discard pile separately on demand. A card being proved cannot enter its own replacement draw. Lost influences stay out of both piles.

For a two-card draw, reserve the first pick before the second. If there is only one card left across both draw piles, take it and refill before the second pick. If one remains in each pile, take both. Two inspected cards from one deck can change order. Split inspections return to their respective decks.

## Seasons

Start in Spring and advance once per round, returning to Spring after Winter. Without Seasons, use normal values year-round.

| Season | Effects |
| --- | --- |
| Spring | Income 2. Tax 3. Intrigue must show at least 1 card. Gossip shows 2 each, or 1 if that is all the player has. |
| Summer | Earn 2. Divine inspects 2 and still collects at most 1. Curse costs the target 3 or an influence. Renounce discards privately. |
| Fall | Purge 6. Overthrow 4. Contract 4. Assassinate 2. Retaliate 4. |
| Winter | No Income. Loot takes up to 2. Summon draws 2 and discards any 2 from the combined hand and draws. Extort takes up to 3. Enforce costs 3 or an influence. |

## Riot

Riot adds immediate wealth victory, removes mandatory Purge and uses a fixed coin supply. An empty treasury triggers Chaos immediately, including during Income. Loot replaces Earn and Overthrow replaces Purge. During Chaos, Tax is unavailable. Selecting a held Lord explains why Tax would return 0 coins. Divine still allows inspection when there are no coins to take. Payments to the treasury restore Order immediately. See [Riot examples and checks](treasury-mode.md).
