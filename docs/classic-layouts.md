# Classic layout review

[Compare the three boards](https://uramaku-development.up.railway.app/layouts/?layout=compare). Open a board to try one turn. Switch views at any step to see precisely the same cards and pending choice. Change the scene or seat count to restart the example. The reset arrow replays it.

| View | Actions and cards | Current turn and prompts | Watch for |
| --- | --- | --- | --- |
| [Table](https://uramaku-development.up.railway.app/layouts/?layout=table) | All eight actions sit below the fanned hand. Choose an action and select a seat on the table. | The center shows the current decision, then confirmation. | Can players find a target and read its coin count with six people around the oval? |
| [Gallery](https://uramaku-development.up.railway.app/layouts/?layout=gallery) | Seats keep a stable grid. Select a row or a held card for its effect, counter and price. Choose a target on the board or from the list. | The right column changes from actions to the pending decision. On phones it sits below the board. | Can players keep track of the attacker when the choices change? |
| [Hand](https://uramaku-development.up.railway.app/layouts/?layout=hand) | Your two cards are the primary controls. Earn and Purge are direct choices. Claim any role opens all six, including bluffs. | Opponents sit in a strip above the hand. The prompt replaces the adjacent controls. | Does the extra tap discourage bluffing? Are opponents easy to compare? |

## A short review route

1. Start in **Your turn**. Preview Tax from the Lord in your hand, cancel, then claim Extort, which you do not hold. Select a target. Switch views before confirming.
2. Open [the six-seat challenge](https://uramaku-development.up.railway.app/layouts/?layout=table&scene=challenge&seats=6). Pass, then decide whether to claim a counter. Replay and challenge instead. Mei holds the Assassin, so a failed challenge and the attack cost both of your cards.
3. In **Gossip**, select one of your cards and turn the private information back down. In **Summon**, replace an influence or discard the draw. In **Hide a card**, pay one coin and choose the card to keep hidden.
4. Open [the six-seat fit check](https://uramaku-development.up.railway.app/layouts/?layout=compare&seats=6&fit=1). Each seat has a third sample card. The header reserves space for Order and Veil. This is a static spacing test. Return to Classic to resume the two-card decision.

## Recommendation

Try Gallery first with six players. It gives the extra card a predictable slot, keeps the two deck counts away from the hands, and has space for readable decisions. Keep Table as the alternative if pointing to a seat feels more natural. Hand is useful for testing whether larger artwork helps players learn their roles at the expense of bluff discovery.

## Scope

These studies never join a room. Other seats pass challenges, decline counters, reveal requested cards and give up the first influence when needed. The challenge timer is off. The shared engine resolves costs, information, replacements and losses. Multiplayer timing, sound, animations, reconnection and the tutorial remain in the regular game. No study has been selected as the new design.

Run `node test/ui/classic-layouts.test.js` for all eight scenes, three layouts and five seat counts. Use `node test/ui/english-rollout.test.js` and `node test/integration/expansion-visibility.test.js` for language and expansion availability.
