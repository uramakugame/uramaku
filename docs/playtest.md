# Current playtest priorities

Focus on following turns before adding more visual effects. Play one Classic match and one Riot match with 3–4 people, including someone unfamiliar with the interface. Then use a two-player room for fast edge-case checks.

## Current development build

Verify that English opens even with a saved Japanese preference. The language buttons stay hidden. Check that a saved Hand preference still opens Table without a view switcher. Send a reaction from the top-right edge of the last influence and verify that it leaves the current decision intact. The [layout studies](classic-layouts.md) remain available separately.

Start with `SHIKI_ENABLED` unset and verify that a Classic lobby, Guide and Riot notes omit the expansion. For the Shiki cases below, use a test environment with `SHIKI_ENABLED=true`. After disabling the expansion, check restored lobbies, active hands and rematches. Automated bilingual coverage still exercises the retained Japanese interface.

## Tabletop parity checks

Use fresh rooms and the [current rules](game-rules.md). The [comparison](tabletop-parity.md) explains the baseline. Run the following on development before releasing to the production branch.

| Check | Expected result |
| --- | --- |
| Tutorials | On Table, confirm Mei uses Purge before you select a loss. Try both factions for Summon and a proven Lord. Follow the treasury through Chaos, recovery and a wealth win. Check that only successful attempts unlock Next scene. |
| Archived bilingual tutorial | Complete 45 steps and replay with Back. Pass before countering, choose one card for Gossip, lose an influence when unable to pay Enforce and challenge the final bluff. |
| Base with three players | Race **Challenge claim** against the target’s **Counter** in both orders. Counter closes the original window on all screens. Pass keeps other players’ responses open. Try both a new counter claim and Allow action. Reconnect and try a stale click from the old window. |
| Intrigue and Gossip | Only intended viewers see the reveal. Return in either order during Gossip. Verify no new turn or income until the final return. Reconnect during a look, then leave a viewer offline for 30 seconds while another player stays. Verify that full concealment skips the wait. |
| Faction with six players | Two clockwise passes, or three in Shiki. Empty one deck and use the other. After both empty, check separate replenishment. A proof never draws itself. |
| Shiki lobby | Check that three influences hide the character choices, two allow at most one pair to be excluded and switching back restores all eight roles. Try Seasons on and off. Omitted roles have no actions or counters. Rematch retains settings and clears private draws. |
| Shiki with Faction and Riot | Reconnect during the second Summer inspection pick and after one Winter discard. Only the actor sees private choices. Check split and same-deck inspections. |
| Spring | First Income and Tax pay 2 and 3 if available. Verify one mandatory Intrigue reveal and two-card Gossip with a one-card exception. |
| Summer | Earn gives 2. Curse requires 5 or more. Offer 3 to the treasury or one loss. Check Purify and private Renounce. |
| Fall | Verify costs 6, 4, 4, 2, 4 for Purge, Overthrow, Contract, Assassinate and Retaliate. An attack still resolves after a payment restores Order. |
| Winter | No Income. Verify Loot 2, Extort 3, Enforce 3 or a loss and two Summon discards from up to five slots. Return to Spring after the last live seat. |
| Display | Check full and narrow game windows with three cards and all eight characters. Confirm keyboard access, announcements, reactions and sounds. Leave match should stay visible beside sound controls. |
| Leaving and winning | Cancel a forfeit, then confirm it. Check that opponents can continue. In a solo room, leaving ends the test match. Check wealth and elimination results, View table, leaving and the host’s Play again button. |

Record the room mode, number of players, language, steps and expected result. Avoid sharing session tokens or a private hand in public reports.

## Earlier playtest archive

The following historical notes describe earlier builds. The checklist above supersedes earlier references to combined counters, public reveals, hand sizes and economy settings.

### Previous guided tutorial

See the [current tutorial route](tutorial.md).

## Following the action

At each pause, ask the newcomer whose turn it is, who is acting against whom, and whether they personally need to respond. Record the phase and what they looked for when they hesitate. Check that action announcements, sound cues and coin/card effects explain the same event and that the Current Turn panel keeps the board steady.

Exercise an action claim, everyone passing early, the default fifteen-second timeout, a custom duration and an untimed claim, a challenge, a counter, a counter challenge and influence loss. Include someone passing while other players are still deciding. Verify that passing removes their prompt and deadline warning and that play moves forward exactly once.

## Card selection and privacy

- Use Summon to keep the drawn card and replace the left influence, then repeat with the right influence. Only the replaced influence should move. Include a same-role replacement and a duplicate-role hand.
- Discard the Summon draw; the held influences should remain still. Repeat with one influence remaining.
- Successfully prove a role claim and replace it, including drawing the same role. The effect should stay on that influence.
- Use Intrigue concealment and influence-loss selection directly on the board. Other browser views must not see a private hand or Summon draw.
- In Riot Mode, confirm Loot stays disabled throughout the Summon preview and replacement selection.

## Coins and feedback

Test the first Earn after reloading, later Earn actions, Hire Blade and Assassinate payments, Extort, Intrigue concealment and Enforce. Verify the correct amounts and recipients, that effects run once, and that a faded badge never flashes back. Coin gain/loss badges now last 1.475 seconds; transfer badges last 1.175 seconds.

Try master mute, gameplay volume and the deadline-warning switch. Check persistence after reload and confirm the turn cue is audible even when Income or other log entries arrive in the same update. Keep another participant's browser open to check which sounds and information are local.

## Treasury transitions

Empty the treasury and confirm Riot activates, Earn becomes Loot and Purge becomes Overthrow. Return coins to the treasury and confirm the normal actions return. Check wealth victory at 10, 12 and 14 coins for 2, 3 and 4+ starting players. Elimination should not change the original wealth goal.

## Recovery and layout

Reload during a challenge, a Summon preview and board replacement selection. Verify the same hand and decision return, with no duplicate draw, payment or action. A challenge deadline should continue across the reload. Check both EN/JP at the desktop widths used by the group, ensuring decision buttons remain reachable without the board changing height on each phase.

## Reporting an issue

Record mode, player count, language, action/counter sequence, actual versus expected behavior, and which player/browser saw it. A short recording is especially useful for animation glitches. Include whether it happened after a reload or reconnect.

## Configurable timer and attack feedback

As host, change the challenge duration, turn the timer off and back on, then start. Guests should see the same settings but cannot edit them. Action claims and counter claims should both use the chosen duration. An untimed claim must not expire or beep; all eligible players passing should still advance it immediately.

Use Purge, Overthrow during Chaos, Hire Blade and Assassinate. Verify each has its own sound and the initiating player moves toward the selected target. Challenge or counter a claimed attack and check that the initial motion does not imply a successful hit. Repeated chat/state updates and reconnects should not replay old attacks. Check gameplay mute and reduced-motion settings.

## Enforce at 2 coins and shared tooltips

Try Extort with 0, 1 and 2 coins against Magistrate. Below 2 coins, Enforce forces an influence loss. With enough coins, check both the payment and voluntary loss options. A failed challenge against a genuine Enforce costs one influence first. If that eliminates the attacker, no payment follows. If the attacker cannot afford Enforce, verify the combined loss. Check a third-party challenge as well. Repeat in Winter at 3 coins and in Riot with exact wealth victories.

Verify the action result names the payer, recipient and amount or names the player losing influence and the cause. Watch from all seats, including the incoming player. Verify the payment appears before Income or the victory screen. Test Earn, Tax, Divine, Extort, Loot, Intrigue and Curse with seasonal changes and a short treasury. Confirm a repeated state update never repeats an announcement.

During the tutorial Extort, click the sidebar and check Sora is gold before hovering. Other opponents must remain unselectable, and the instruction should name Sora. Compare tooltips in both pages and both languages: headings, action/counter sections, colors, fonts and spacing should match. Enforce must say 2 coins, and the removed challenge warning should not appear.

## Gossip challenge order and full-distance attack motion

Have the Intrigue initiator challenge genuine Gossip. Verify the proof and Courtesan replacement, then the failed challenge loss, then private selection from the surviving influences. No one sees the replacement unless the player selects it for Gossip. Repeat with a third-party challenger, both slots, duplicate Courtesans, previous public intel, final-card automatic losses and a reload. The third party must receive no private Gossip hand. Catch a bluff and verify that only the original Intrigue proceeds.

For Purge, Overthrow, Hire Blade and Assassinate, watch the visual copy reach the targeted player card and fade. Try same-row and cross-row targets, different card sizes and a narrow viewport. The board must remain clickable during the effect. Check reduced motion, canceled animation cleanup, unique sounds and no replay after a repeated state update.

## Card turns

Reveal an unknown influence through loss, Intrigue, Gossip and a public information share. Watch the hidden back turn to the permitted role. Check both slots, a private discovery of only slot 1, and a previously known card shifting after the other card is lost. Uninvolved players must keep their cards hidden. After a Gossip proof, the replacement stays undiscovered even after the challenge penalty is settled; only the old Courtesan was exchanged. Uninvolved players must not see that private reveal.

Summon should flip its private preview only for the drawer. Keeping it slides only the selected old influence down, brings the replacement down face down, then flips it in place; discarding it slides only the private preview down and leaves both held cards still. Include an identical-role replacement and a successful role proof. Check both languages, reduced motion, rapid state/language updates and repeated snapshots. The animation should clean up and leave the card’s original controls usable.


## Opening deals and exchanges

Start a new room in Standard, Treasury and faction-visible play. Watch your two cards arrive face down and turn in place; other players’ cards must stay face down with the appropriate back. Inspect Standard red, Order gold and Underworld purple designs for cropping or unwanted brightness/tint changes. Tutorial entry and Restart should use the same opening sequence; a language switch, ordinary update or reconnect should not deal again.

Keep a Summon draw into each slot and successfully prove an action and a counter claim. Check discard-down → replacement-down-face-down → flip-in-place, including same-role draws, duplicate roles and one remaining influence. The untouched slot must remain still. A publicly proved card may be visible while leaving; its replacement remains private until another effect reveals it. After proving Gossip and resolving the challenger’s loss, the replacement must remain hidden; the other exchanged influence remains known.

During each stage, let another player respond quickly, switch languages or trigger a normal state update. Motion should continue once in the correct slot, without a flash of the new face, frozen overlay or double replay. Controls must remain usable. Reload midway and confirm the final server hand returns without replaying the deal. Repeat with reduced motion enabled: the final cards should appear immediately.


## Deal, impact and counter sequencing

Start a new match in both languages. Match Start/対戦開始 should appear during the deal. Wait for the last arrival and your last opening flip, then the popup fade, before the red turn outline and first turn cue appear. Switch language or receive a normal state update midway: the outline must remain suppressed and the deal must not restart. Reduced motion should show the settled state immediately.

Use Purge and Riot Overthrow against two influences, choosing a loss as quickly as possible. Repeat against one remaining influence and on the final opponent. The attack should finish before the lost card turns, with a short pause; the loss badge must also wait. A state update during the delay must not expose the role early. A victory overlay or ending sound should follow the pending visual sequence. Check that no gameplay response is blocked by decorative layers.

Claim Hire Guard as a defender: its card copy should travel toward the original attacker. Claim False Trail: the defender should make only a small nudge toward the attacker. Challenge or pass each counter and check there is no repeated flight at resolution.

Check all three backs fill the slots, stay centered and appear about 10% darker in both resting cards and animation faces. Listen for different paper-like draw/discard cues at the appropriate stage, including a discarded Summon preview and proof replacement. Try mute and independent gameplay/chat volumes; verify no duplicate draw/discard sound after a rerender.


## Deck visualizer, bleed and reference widths

Start Standard and faction-visible games with different seat counts. The starting deck count should be `18 − 2 × players` (14 for two players, 2 for eight). Confirm the deck sits above the shortened log, with the log's top/bottom aligned to the player board on desktop. Narrow the window and switch EN/JP: the panels should stack without stretching Current Turn. Long log histories must scroll inside the log.

In faction mode, note the top back before using Summon or proving a role. The drawn card should have that faction; the deck then shows the next card's back and one fewer card. During a challenged truthful Summon, proof and preview consume one card each at their respective resolution points. Keeping or discarding the preview should not change the count again. Standard views must show only red backs. Reload and compare two browsers/spectators for matching counts and faction visibility.

Exhaust the pile with reusable discards available: show 0 and the reshuffle note, then refresh the count/back after the next draw shuffles them. A completely empty draw and discard supply should show the empty note. No future faction should be guessed while the pile is empty. Permanently lost influences do not replenish the pile.

Inspect resting backs, opening deals, flips, replacements and the deck image for the former top/bottom bleed. Centering and 10% darkening should remain consistent. Open Actions in both languages and verify the slightly narrower role/action/counter columns still wrap names clearly while the descriptions have more room.


## Public lobby checks (Stage C)

- Create a new room and confirm it is Private with a 15-second timer. It should not appear in Browse rooms from another tab.
- Set a name, switch to Public, search the list by name/code, and join using the existing nickname dialog. Test both English and Japanese.
- Switch back to Private and confirm the list removes it while existing players remain connected and its code still works.
- Restart the server and reconnect the owner; the saved public name/visibility should reappear without changing seats.
- Confirm lobby EN ⇄ JP sits immediately left of Leave room. Check the 10–60 timer bounds and disabled timer. Existing valid saved durations should remain configured.
- Open Actions | How to play and switch between Actions, How to Play and Riot Mode. Treasury/Riot explanations should appear only in their own tab.

Cleanup and active-match disconnected-player kick controls are implemented in Stage D; verify an offline kick preserves any other player’s pending penalty.


## Parallel decisions and board Summon

- Challenge a genuine Summon while holding two influences. See the proved Magistrate get replaced before the drawer's private top card flips in place on the deck. No private draw or Summon choice should appear until the challenger selects their lost influence. Then the public loss must flip before the private deck preview opens. Complete the Summon choice before next-turn Income.
- Repeat using identical-role draws, a one-card Summon hand, EN/JP, reduced motion and a language switch during proof/arrival. The preview must not replay, cover the board or change Current Turn height. Instructions and Discard draw must remain in Current Turn, with no Deck heading or duplicate card design.
- Refresh and restart the server with both decisions open, then with either one completed. Each saved card, choice, balance, pending ID and original turn anchor should be restored.
- Challenge true Tax, Intimidate, Authority or False Trail: see the payout/block immediately, then choose the loss. Final-opponent automatic Tax victory keeps its previous behavior.
- Challenge Extort and try both allowing it and claiming a counter before choosing the owed loss. Defenses remain available; accepted coin transfers happen once. With a third-party challenge, have the target respond independently. Repeat a counter challenge while an earlier penalty is still open.
- For Intrigue, challenge as the target and verify your influence loss happens first; challenge as a third player and verify the actual target may respond while you select your loss.
- Test an owner kick/forfeit during each lane; other players' required choices survive. A departing voter must not leave a fully passed counter waiting forever with the timer disabled.

## Unified target response update

Use the [decision reference](architecture.md#decisions-and-timers) for current online timing. [Earlier response notes](unified-target-responses.md) describe an older build.

## Action effects and turn handoff

Use Extort against the player whose turn is next. The target should visibly lose 2 coins, then receive 1 Income after the turn-border animation. Check the claimant receives 2, and there is no combined −1 badge. Repeat with Tax, Enforce, Intrigue concealment, attacks, blocks and Summon replacements. The departing turn stays indicated until action effects finish; then the incoming border pulses, Income appears, and actions unlock.

Chat and Leave remain usable. During a replacement, change languages and verify the sequence does not restart. Leave during a transfer and verify no old floating tokens or queued turn can return. Reduced motion should immediately show the confirmed state without a decorative delay. Normal challenge deadlines continue on the server. See [turn presentation](action-turn-presentation.md).
