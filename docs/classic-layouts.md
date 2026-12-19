# Archived Table and Hand studies

Only Table appears in live matches and practice scenes. These links open a separate design comparison.

[Compare both layouts](https://uramaku-development.up.railway.app/layouts/?layout=compare). Both use the same influences, roles, turn and pending choice. Switching between them preserves the decision. Gallery remains accessible in the footer.

| Layout | Your turn | Decisions |
| --- | --- | --- |
| [Table](https://uramaku-development.up.railway.app/layouts/?layout=table) | Choose an action below the board or select an influence in your hand. | Select the target directly on the table. Claims and responses appear in the center. |
| [Hand](https://uramaku-development.up.railway.app/layouts/?layout=hand) | Select a held role or open **Claim any role** for the full cast. | Choose a target from the list or from the opponent strip. Respond beside your cards. |

In Table, select a role to read its action before confirming. The center stays clear for decisions, and both hands keep their positions. Table waits 850 ms before showing the next seat’s income and lets visible replacements finish. Reduced motion skips the pause.

Both layouts use the same background. In Riot, an empty treasury dims the board and adds a soft glow at the edges. The normal colors return when the treasury receives coins.

## Watch an opponent replace an influence

- [Opponent · Renounce](https://uramaku-development.up.railway.app/layouts/?layout=table&scene=renounce&modes=shiki,seasons&season=spring) starts with Mei claiming Abbot to counter your Curse. Pass to see her public discard and face-down replacement. Change to Summer to see the private discard. Challenge to have Mei prove Abbot first.
- [Opponent · Summon](https://uramaku-development.up.railway.app/layouts/?layout=table&scene=opponentSummon) starts with Mei claiming Magistrate. Pass to see a face-down exchange. Turn on Shiki and Seasons and choose Winter to see two exchanges.

## Try a round

1. Open [Opening draw with six players](https://uramaku-development.up.railway.app/layouts/?layout=table&scene=deal&seats=6&modes=seasons,factions,riot). Select **Start deal**. With Factions active, pick Order or Veil each pass. Watch the remaining counts change as the influences arrive.
2. Select **Your turn** and choose Tax. The confirmation reads **Claim Lord**. Try Summon and check **Claim Magistrate**. Select **Next turn** after resolving an action to let the other seats act and advance the game.
3. In [Hand during Summer](https://uramaku-development.up.railway.app/layouts/?layout=hand&scene=divine&seats=4&modes=seasons,factions&season=summer), inspect two influences. Try both from one deck and one from each. Reordering is available only when both return to the same deck.
4. In [Winter](https://uramaku-development.up.railway.app/layouts/?layout=table&scene=summon&seats=6&modes=seasons,factions&season=winter), use Summon. Discard any two influences from your hand and the private draw.
5. In [Riot with an empty treasury](https://uramaku-development.up.railway.app/layouts/?layout=hand&scene=chaos&modes=riot), try Loot and Overthrow. Returning coins to the treasury ends Chaos.
6. In [Spring Intrigue](https://uramaku-development.up.railway.app/layouts/?layout=table&scene=privacy&modes=shiki,seasons&season=spring), compare the Intrigue and Gossip notes. Allow Intrigue, pay 2 and choose the two influences to hide. Replay to try Gossip instead.

## Controls and scope

The Shiki switch changes the deck, starting coins and hand size. Select it to enable the separate Seasons switch. Factions and Riot can be combined with either deck. Classic clears the optional modes and keeps the chosen deck. Older links that include `modes=seasons` still open with Shiki and Seasons. Changing the mode, scene, season or number of seats resets the sample position. The opening deal always starts in Spring when Seasons is active. The season selector jumps to a midgame example. The current round controls prices and income.

The preview and practice scenes read Shiki availability from the same `SHIKI_ENABLED` flag as multiplayer. No browser setting overrides that flag. Sound and mute preferences use the shared controls. Reduced motion suppresses card flights and decorative weather.

These examples use a fixed seat order with **You** first. Opening hands come from a shuffled deck. The other scenes have repeatable hands for comparison. Outside the opponent examples, scripted opponents pass challenges, decline counters, show requested cards, pay when possible and lose their first influence. Between turns they Earn, Loot during Chaos or Purge when required. The practice board does not join or save a live room.

Run `node test/ui/classic-layouts.test.js` to exercise the layouts, mode choices, private decisions, deal, sounds and cleanup.
