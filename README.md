# URAMAKU

Uramaku is a multiplayer hidden-role card game with a Classic setup and three combinable modes, Seasons, Factions and Riot. The current build opens in English. Japanese translations, artwork and stored preferences remain available for a later release.

The online game is the source of truth for mechanics and terminology. Start with the [current rules](docs/game-rules.md), [ability names](docs/nomenclature.md) and [playtest checklist](docs/playtest.md). The [December 18 tabletop comparison](docs/tabletop-parity.md) records an earlier print edition. Cards and rulebooks are revised separately. The bundled Classic PDF stays pinned by checksum in `scripts/build-rulebook.js` until its next approved update.

The development and pull request checks include a production image build, a dependency audit and a browser check. `npm run test:browser` needs Chrome installed. It uses two isolated browser processes and a temporary loopback server for Shiki, private returns, challenge resolution and mobile room recovery. It also measures a cold home page at 4 Mbps and verifies that standard and Faction deals request only the selected backs, including a draft with delayed images.

## Run locally

Use Node.js 26 (the tested version is recorded in `.nvmrc`). From this directory, install the locked dependencies and start the server.

```bash
npm ci
npm start
```

Open http://localhost:3000. Create a room, browse public lobbies, or join a four-character code from another browser or tab. Mark every player ready, then start the match. The host chooses the deck before selecting optional modes. Classic starts with 2 influences. Shiki adds Shrine Maiden and Abbot, starts with 3 influences and turns on Seasons by default. The host can turn Seasons off or choose 2 influences and optionally exclude one pair. Factions and Riot work with either deck.

The summary below the room name shows the selected modes, starting influences, any excluded pair and starting coins. With 2 influences, each player starts with 1 coin and Riot offers 5, 6 or 7 coins per player (default 5). With 3 influences, each player starts with 2 coins and Riot offers 6, 7 or 8 (default 6). Both supplies include starting coins. Changing the hand size resets the supply to its new default. See the [Riot rules](docs/treasury-mode.md) for examples.

Use the pencil next to the room name to rename it. Set visibility and capacity above the player list. Advanced settings hold the challenge timer. The timer starts at 15 seconds and can be set to 10–60 seconds or disabled.

The server now saves rooms and reconnect credentials in SQLite at `data/uramaku.sqlite` by default. Restarting it restores the saved hands, deck, turn and pending decision. Keep the `data/` directory when updating the application. A browser tab's private token restores its original seat; language and sound preferences stay in browser storage. Recovery after closing the tab is not guaranteed. No database installation is needed with Node 26.

After replacing an older installation, restart the server and reload the browser tabs to load the English identifiers and new asset paths.

## Availability

Shiki and Seasons are hidden by default. Set `SHIKI_ENABLED=true` in the Railway service variables for the desired environment and redeploy. Locally, run `SHIKI_ENABLED=true npm start`. The server reads the variable at startup. Set it to `false` or remove it and restart to hide the setup, expansion guide and seasonal Riot notes. Only `true` and `1` opt in.

When disabled, the server rejects expansion setup requests, including from older clients. Restored waiting rooms and rematches return to six roles and two cards. A match already in play retains its original hand size and pending decisions until completion. This setting controls gameplay access. The shared client still includes expansion logic.

The language switch is controlled by `languageToggleEnabled` in `shared/i18n.js`. The English build leaves the stored preference intact. Bilingual tests exercise both languages separately.

## Tutorials

Open [Tutorials](https://uramaku-development.up.railway.app/tutorial.html) or select **Tutorials** in the lobby. Choose a tutorial, try the decision and replay it for a different outcome. Your browser remembers completed tutorials. Saved Hand links open the same exercise on Table. See [tutorial coverage](docs/tutorial.md).

## Home page and lobby

[Open the development game](https://uramaku-development.up.railway.app/) or [try the sample lobby](https://uramaku-development.up.railway.app/?preview=lobby). Both use Jade. The sample uses the same setup controls with four simulated players and the server’s Shiki availability setting. It does not create a room or connect to multiplayer. Leave the sample to host a game.

### Classic rulebook and in-game guide

The home page opens the [illustrated Classic PDF](https://uramaku-development.up.railway.app/rulebook/uramaku-classic.pdf) in a new tab. The game serves the original 16 pages as a single static PDF. The 21 MB file is stored in two parts to fit the source upload limit. Docker builds, `npm start`, `npm run dev` and `npm test` join them and verify the original SHA-256. Run `npm run build:rulebook` before serving the public folder directly.

To publish a new approved edition, run `split -b 10800000 -a 1 filename.pdf rulebook/uramaku-classic.pdf.part-` and update the expected checksum in `scripts/build-rulebook.js`. If the number of parts changes, update the list and remove obsolete parts.

How to Play opens first. Actions always comes first in the tab order. Seasons, Factions and Riot appear when enabled in that room. Each browser tab remembers the last guide page separately for setup and the current match. A rematch starts on How to Play. The Actions tab shows base rules in the lobby. During play it updates the affected actions and counters for the current season. The guide follows the selected characters and treasury state. Reading the guide does not pause the challenge timer.

**Play with 3 bots** asks for your nickname just like **Create room**. Once you submit it, you and three bots are seated in a private lobby. Share the code to invite friends. Bots are ready immediately and count toward the six seats. The host can kick any bot before the match. For example, remove two bots to play with four friends and one bot. Once everyone is ready, select **Start match**. In an empty private lobby, **Play with 3 bots** seats the bots and leaves the lobby open.

A solo match starts with the human player. With friends, seats shuffle as usual. The remaining bots stay for a rematch. Another human can inherit the room if the host leaves.

Bots weigh influence, available attacks, turn order and wealth before choosing a target. They usually let attacks on a stronger rival proceed, and take fewer speculative challenges early. A known bluff, a last influence at risk or an immediate win can change that decision. The [strategy and personalities](shared/bot-strategy.js) use public information and the acting seat’s own observations.

The [bot scheduler](server/bots.js) allows 3 seconds before the first bot responds to a claim targeting a human. You can respond immediately. Ordinary results stay up for 1.7 seconds, with separate [display times](shared/solo-pace.js) for challenges, verdicts and losses. Human-only games keep their existing timers.

During a Seasons match the guide follows the table’s colors. At 860px and below the match toolbar is hidden to give the board more space.

## Test scenes and step through a bot game

On development, use **Card art** in the lobby or during play (under **Match menu** on small screens) to compare **Ink & Ivory** with **Vermilion A**, **B** or **C**. Each set has all eight roles. Switching updates the current hand and action portraits in place. The preference stays in this browser and also applies to tutorials, the scene tester and the bot table. Ink & Ivory remains the default.

The sample lobby and review table are available locally and on the Railway `development` branch. The server checks `RAILWAY_GIT_BRANCH` first, then the Railway environment name. Production without a development identifier keeps previews disabled. On `main`, a sample lobby link opens the regular home page and the review table is unavailable.

Open the [scene tester](https://uramaku-development.up.railway.app/layouts/) to select a scene, player count, layout, modes and season. Turn on Riot for the Enforce examples. [Try an underfunded Extort](https://uramaku-development.up.railway.app/layouts/?modes=riot&scene=enforce) and pass or challenge Mei’s counter. The examples run locally with scripted opponents.

Open the [bot table](https://uramaku-development.up.railway.app/layouts/bots.html) to play against three bots. Use **Back**, **Next** and **Auto** to review each decision. Select **Watch bots** to let a bot control your seat too. The review runs locally in one tab. See [playback controls and examples](docs/classic-layouts.md).

## Project map

| Directory | Contents |
| --- | --- |
| `server/` | HTTP/Socket.IO entry point, SQLite store, durable transitions, lifecycle, abuse guards and reconnect sessions |
| `shared/` | Shared game engine, bilingual terminology, rules reference and deterministic tutorial route |
| `public/js/` | Browser game, tutorial and audio code |
| `public/js/components/` | Shared action/decision panels, influence cards, card dealing/exchanges, flips, tooltips and feedback |
| `public/js/config/` | Action artwork catalog used by both pages |
| `public/css/source/` | Twelve ordered CSS source modules |
| `public/css/` | Generated game stylesheet and tutorial-specific styles |
| `public/assets/` | Role portraits, three approved card backs, interface icons, logo and lobby banner |
| `test/` | Tests grouped by gameplay, economy, integration, localization, tutorial, UI and assets |
| `scripts/` | Stylesheet builder, regression/load runners and safe SQLite backup/restore |
| `docs/` | Architecture, terminology, current rules, artwork notes and historical release notes |

## Where to make a change

| Task | Start here |
| --- | --- |
| Change a role's name or printed ability text | `shared/i18n.js` |
| Change role/action relationships | `shared/roles.js` |
| Change gameplay resolution | `shared/game.js` (also exported by `server/game.js`) |
| Change socket events or room management | `server/index.js` |
| Change room UI or decisions | `public/js/app.js` |
| Change beta, artwork, Kickstarter or About information | `public/js/components/project-info.js` and `shared/i18n.js` |
| Change deployment validation or browser origins | `server/runtime-config.js` |
| Change action availability explanations, decision cues or animations | `public/js/components/game-feedback.js` |
| Change sound cues or volume controls | `public/js/audio.js` |
| Change role-card markup | `public/js/components/role-cards.js` |
| Change opening/attack/reveal sequencing | `public/js/components/presentation-flow.js` |
| Change deal/discard/arrival animation | `public/js/components/card-motion.js` and `public/js/components/game-feedback.js` |
| Change card-turn animation | `public/js/components/card-flip.js` and `public/css/source/10-turn-feedback.css` |
| Change role/action tooltip layout or events | `public/js/components/role-tooltips.js` |
| Change practice goals or feedback | `public/layouts/lessons.js` |
| Change the practice boards and scripted opponents | `public/layouts/views.js` and `public/layouts/scenes.js` |
| Change deck panel and its count/back display | `public/js/components/game-panels.js` (`deck`), `shared/game.js` (`publicState`) |
| Change shared action/decision markup | `public/js/components/game-panels.js` |
| Replace a character portrait | `public/assets/portraits/`, then update `artwork-manifest.json` |
| Replace a card back | `public/assets/card-backs/`, then update its `artwork-manifest.json` |
| Change action artwork | `public/js/config/action-assets.js` |
| Change Actions reference column widths | `public/css/source/03-game-components.css` |
| Change shared visual styles | `public/css/source/`, then run `npm run build:css` |

## Verify changes

```bash
npm test
npm run test:economy-stress
npm run test:load
```

`npm test` discovers every regular test file in the grouped test directories and checks the generated stylesheet. The separate stress test runs 1,560 seeded matches across 520 configurations, including one run with departures per configuration. Set `SEED` to repeat a different sequence. Focused commands include `test:gameplay`, `test:integration`, `test:ui`, `test:tutorial`, `test:localization`, `test:assets`, and `test:economy`.

`test:load` starts an isolated local server and real Socket.IO clients for 25/50/100/200 four-player rooms, with SQLite on disk and normal request limits. It takes several minutes and saves aggregate results in `load-results/`; it never targets a public server. See [load measurements](docs/load-test-report.md) for the method and limits.

## Home and project information

Home now has a compact wordmark, Public beta badge, visible AI artwork disclosure and a planned Kickstarter physical-edition section. About/artwork/development information works at `/about.html`; Kickstarter and feedback links are explicitly marked inactive placeholders. New copy and components are shared and bilingual. Approved artwork files are unchanged. See [homepage review notes](docs/public-beta-homepage.md).

## Public multiplayer preparation

This build includes Stage A correctness fixes, Stage B durable game state/reconnection, Stage C public room discovery, and Stage D disconnected-player controls, cleanup and abuse limits. Rooms start Private. The owner can name a lobby and change its visibility; public lobbies with available seats appear under **Browse rooms** on Home. Private invitation codes and spectator entry still work. The lobby language toggle sits beside Leave room, and Riot rules have their own guide tab.

Use fresh rooms after rule changes. Keep `data/` for ordinary persistence and metrics. There is no migration for an in-progress game from another rules version. Updates within a match use durable decision IDs and private, seat-specific snapshots.

After a match, the owner can choose **Play again** in the result dialog or on the completed board. Everyone returns to the same lobby with the same code, settings and valid seats, including spectators. Human players mark ready again before a fresh deal. Bots are ready automatically. Old hands and private information are cleared. Players who left or were kicked are not restored.

During a match, the owner can kick an offline guest through the existing forfeit flow. Multiplayer matches expire after five uninterrupted minutes with no connected players or spectators. Reconnecting before the deadline resets the countdown and restores the current game. Waiting lobbies and solo games use the same five-minute default. Completed rooms close when everyone leaves. Disconnects do not transfer ownership.

Stage E adds a Dockerfile, persistent-volume/origin checks, local load measurements and optional SQLite backup/restore commands. The game is running on Railway Trial at https://uramakugame.com; the owner verified gameplay, public/private discovery, reconnection and restart persistence. The Railway-IP follow-up supports the edge's documented `X-Real-IP` through explicit `TRUST_RAILWAY_PROXY=1`; deploy this code before enabling the flag, with `TRUSTED_PROXY_HOPS=0`. See the [Railway deployment guide](docs/railway-deployment.md) for deployment and remaining live checks. Scheduled backups are intentionally skipped; spending alerts are deferred until Hobby. [Stage D lifecycle and limits](docs/hosting-stage-d.md), [Stage C](docs/hosting-stage-c.md), [Stage B](docs/hosting-stage-b.md) and [Stage A](docs/hosting-stage-a.md) remain as release history.

## Read next

- [Architecture and state flow](docs/architecture.md)
- [Railway deployment, volume and backup guide](docs/railway-deployment.md)
- [Load tests and hosting cost scenarios](docs/load-test-report.md)
- [Canonical names and identifiers](docs/nomenclature.md)
- [Current gameplay rules](docs/game-rules.md)
- [Riot Mode](docs/treasury-mode.md)
- [CSS maintenance](docs/styling.md)
- [Artwork and source provenance](docs/artwork.md)
- [Review and reorganization notes](docs/review.md)
- [Tutorials and controls](docs/tutorial.md)
- [Current playtest priorities](docs/playtest.md)
- [Elimination action feedback](docs/attack-feedback.md)
- [Historical release notes](docs/history/README.md)

## Private engagement metrics

Room creation, match starts/completions, four mode combinations and player participation are recorded as daily aggregates in SQLite. The optional password-protected EN/JP dashboard lives at `/admin/metrics`; set `METRICS_PASSWORD` in the Railway service to enable it. See [engagement-metrics](docs/engagement-metrics.md) for setup, exact definitions, privacy, migration and timing diagnostics.

## Challenges and counters

During an action challenge, the target can press **Counter** to close challenges for everyone immediately. The normal picker then offers legal counter claims and **Allow action**. **Pass** preserves the other players’ chance to challenge and the target’s later counter option if the action stands. Challenging the action gives up that option. A counter claim opens its own challenge window. See [game decisions](docs/architecture.md#decisions-and-timers).

## Turn presentation and wealth targets

For 2 / 3 / 4+ starting players, Riot wealth victory requires **10 / 12 / 14 coins** with two starting influences or **12 / 14 / 16** with three. The shared presentation queue shows action effects first, a 520 ms turn-border handoff second, and the next player’s Income last. Action controls become available as Income starts; its animation is nonblocking; reactions and leaving remain usable. See [turn presentation](docs/action-turn-presentation.md).

## Information feedback and reactions

A private look can be turned face down. Players can talk about information, but cannot share an authenticated reveal. React offers six short bilingual preset bubbles, with a four-second cooldown and no gameplay/SQLite changes. Both features share components with the tutorial. See [intel and reactions](docs/intel-and-reactions.md).

The latest build caps matches at six players, with an owner-selected 2–6 lobby capacity (default 6). Six player cards share the existing board footprint with in-board match information and draw/discard piles. Free-form chat is disabled. Owner Kick buttons appear directly beside offline players and require confirmation; connected players cannot be kicked. The match has no public-beta footer. Riot Mode uses Order and Riot indicators with distinct Loot and Overthrow icons. See [local changes and playtest](docs/six-player-table-and-riot.md).
