# Practice scenes

Open `/tutorial.html`. Choose a specific decision or start with the opening deal. Table and Hand share the current selection. Each scene ends after the practice decision and gives feedback based on the choices made. Replay resets the example. In Table, the white heading names the task. Decisions use the same prompts as the practice board. Next scene opens the following exercise after you succeed. After a missed goal, choose Replay to try again. All scenes returns to the menu.

| Group | Decisions |
| --- | --- |
| First steps | Opening hand, Earn, Tax, challenging a claim |
| Take an action | Extort, Intrigue, Summon, Assassinate, Contract, Purge |
| Defend your hand | Passing and countering an attack, stopping Extort, Authority and Gossip, paying to hide influences, losing an influence |
| Game modes | Factions draft, Riot with an empty treasury |
| Shiki | Expanded opening hand, Curse, Purify and Renounce |
| Seasons | Spring Tax, Spring Intrigue and Gossip, Summer Divine, Fall Purge, Winter Summon |

Shiki and Seasons exercises require `SHIKI_ENABLED=true`. The menu respects this setting even on direct links. For example, `/tutorial.html?layout=table&lesson=divine` opens the Summer exercise on Table when enabled. The practice page never joins a multiplayer room. The only saved lesson data is a local completion mark per scene. Blocked browser storage does not prevent play.

`public/layouts/lessons.js` supplies the goals and feedback. The scenarios, engine, influences, controls, animation and sound are shared with the layout preview. `node test/tutorial/practice-scenes.test.js` plays every scene in both layouts.

## Archived guided Classic match

The earlier bilingual scenario remains at `/tutorial-guided.html` for reference. The lobby now opens the scene menu.

The 45 English and Japanese steps use the multiplayer rules engine with a fixed four-player deal. The learner has Lord and Courtesan. Mei has Assassin and Swordsman, Akira has Assassin and Magistrate, and Sora has Courtesan and Magistrate. Everyone starts with 1 coin.

| Round | What to observe |
| --- | --- |
| 1 | Prove Lord for Tax. Mei loses Swordsman and bluffs Intrigue. Pass, then claim Gossip and choose one influence. Sora's separate Intrigue receives a private reveal and payment. |
| 2 | Summon draws Swordsman. Mei's Assassinate meets False Trail. Retaliate costs 5 before the counter challenge. |
| 3 | Try Extort on Sora. Her Enforce is genuine and you cannot pay. Lose Kingpin. Discuss Mei's Assassin without publishing proof. |
| 4 | Summon replaces Magistrate with Assassin. Bluff Gossip and privately see Sora's chosen Magistrate. |
| 5 | Pay 3 to Assassinate. Sora loses Courtesan, then replaces Magistrate through Summon. |
| 6 | Earn to reach 2. Challenge Sora's Extort bluff. Her last Lord is lost and you win. |

The six learner balances immediately after Income are 2, 5, 1, 2, 3 and 1. Back and replay must reproduce the same hand, coins, private state and turn. `test/tutorial/tutorial-flow.test.js` verifies every checkpoint and all 18 cards. The guide has separate Shiki and Riot tabs. The scripted match teaches Classic.
