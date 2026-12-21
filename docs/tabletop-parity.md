# Uramaku and Shiki · Tabletop comparison

**18 December 2026** · The biggest changes are who gets to respond to a claim, what can be proved to the table, and how Faction cards enter play. Shiki adds rules throughout the turn, from the opening deal to a win during Income.

**Online timing update** — During the original challenge, the target can now select **Counter** to end the window for everyone, then claim a counter or allow the action. **Pass** retains the timing described below. This is an online playtest change. The comparison below records the printed rules at the time of review.

## Baseline and evidence

I compared the source on [production main](https://github.com/uramakugame/uramaku/tree/db278078df65b54c6c5fa6d51937eb23aa52e0fb) with the latest physical materials. [Development](https://github.com/uramakugame/uramaku/tree/4a6385d6c20fe78535a18ad4fe6036a187dbe302) had the same source tree before this change. The comparison uses the repository. I could not independently check which build the public domain served.

The physical references were `URAMAKU_Rulebook_EN_Proof_07.pdf`, `URAMAKU_Shiki_Rulebook_EN_Proof_05.pdf` and the jumbo reference card. These take precedence over earlier discussions about Mercenary, a snake draft and a higher Curse threshold. The printed name is **Swordsman**. The two expansion roles are **Shrine Maiden** and **Abbot**.

## What already matched

Classic already supported 2–6 players, six characters with three copies each, two hidden influences and one initial coin. The basic turn, mandatory Purge at 10 outside Riot, three-coin Assassinate, coin transfers, permanent face-up losses and last-player victory carried over. The base Riot wealth goals already matched. Earlier notes about a Treasury-only mode and other victory thresholds were out of date.

## Changes in the development build

| Area | Earlier online behavior | Current physical rule and implementation |
| --- | --- | --- |
| Claim timing | A target could immediately preempt the challenge window with a counter. | Finish challenges first. Then offer a counter only to the target, provided they did not challenge. A counter opens its own challenge window. |
| Proof | The old discard and draw order could make the proved card available to its own replacement. | Reserve the proved card until the replacement has been drawn. Lost cards never return. |
| Intrigue | Previously discovered cards could become ineligible. A viewer could publish discoveries as proof. | Each surviving card can be concealed for 1 coin paid to the investigator. A private look can be closed. Players may talk about a look but cannot display it publicly. |
| Gossip | Both hands were exchanged before proof replacement and the challenge penalty. | Resolve proof and losses first. Each player privately shows one chosen card. Spring increases that to two if held. |
| Swordsman | Hire Blade and Hire Guard. | Contract and Retaliate, both 5 coins. Retaliate is paid on declaration even when challenged. |
| Enforce | The engine collected automatically when affordable. | The Extort player can pay the Magistrate or lose an influence. If unable to pay in full they lose an influence. |
| Faction | One shuffled deck with visible backs. | Order and Veil have separate draw and discard piles. Draft one card per seat clockwise each pass. Choose a deck on later draws. Recycle only once both draw piles are empty. |
| Riot | Default supply of 6 per player. | With two influences, supply defaults to 5 including the starting coin. With three, it defaults to 6 including both starting coins and the wealth goals increase by 2. |
| Shiki | No expansion setup, seasonal cycle or three-card decisions. | Add six cards, Seasons enabled by default, two or three cards per player, and a selectable cast. All combine with Faction and Riot. |
| Guidance | Tutorial and help described the old timing and public reveals. | Updated English and Japanese controls, reference, action costs and 45-step Classic tutorial. |

See the [rules and season table](game-rules.md) for each action, trigger and exception.

## Online decisions to review

- **Room size.** A custom cast must leave at least two cards after the maximum table is dealt. For a six-character swap with six seats, choose two cards per seat. Three cards per seat require all eight characters. This keeps a two-card draw possible without recycling a loss.
- **Private looks.** The viewer turns cards down using the on-card control. A new look replaces the old one. Exchanging or losing a card clears the corresponding knowledge. No public reveal command can authorize proof of a private look.
- **Timing.** Keep the existing optional online timer for challenges only. When a single deck is available the engine draws from it automatically. Two-card draws reserve the first pick without exposing its role until both picks are committed.
- **Art.** The base portraits remain untouched. The approved Shrine Maiden and Abbot faces and all three 300 dpi backs are now in use. See [artwork](artwork.md). The two interactive designs remain separate from the live room.
- **Saved rooms.** Use fresh rooms for this change. There is no conversion of an in-progress match from the old challenge, investigation or single-pile rules. Rematches preserve settings and clear all hands, draws and observations.

## Validation and release

The automated checks cover the rule changes, both languages, the tutorial, hidden information, room admission, SQLite, reconnects and invalid or replayed commands. The seeded simulation checks card identity, supply and progress on every step of **1,440 matches per seed**. It exercises every player count, both Faction and Riot switches, base play, Shiki with and without Seasons and two six-role variants. These checks test game rules and progress. Balance still needs playtesting.

Five seeds completed **4,800 simulated matches**. All 89 test files that could run without a listener passed, as did the generated stylesheet check. The same 15 integration files encountered a local port-binding denial on the original and updated builds. Six recovery scenarios also passed through an in-process transport with real SQLite. These checks do not verify live network behavior or rendered layout. The [playtest checklist](playtest.md) covers the remaining live-room and display checks before production. Run `npm test` with a working local listener and `npm run test:economy-stress` with Node 26. The engine and the browser use the same rules, prices and bilingual labels, so the upcoming redesign can retain the server protocol and replace the presentation independently.
