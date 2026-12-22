# Canonical game names

Use the identifiers below throughout engine state, socket payloads, browser code, tests and portrait filenames. English display names and Japanese translations live in `shared/i18n.js`. Role relationships live in `shared/roles.js`.

| Role | Role ID | Japanese | Action | Action ID | Counter | Counter ID |
| --- | --- | --- | --- | --- | --- | --- |
| Lord | `lord` | 大名 | Tax | `tax` | Authority | `authority` |
| Courtesan | `courtesan` | 花魁 | Intrigue | `intrigue` | Gossip | `gossip` |
| Swordsman | `swordsman` | 用心棒 | Contract | `hireBlade` | Retaliate | `hireGuard` |
| Assassin | `assassin` | くノ一 | Assassinate | `assassinate` | False Trail | `falseTrail` |
| Magistrate | `magistrate` | 奉行 | Summon | `summon` | Enforce | `enforce` |
| Kingpin | `kingpin` | 親分 | Extort | `extort` | Intimidate | `intimidate` |
| Shrine Maiden | `shrineMaiden` | 巫女 | Divine | `divinate` | Ward | `purify` |
| Abbot | `abbot` | 住職 | Curse | `curse` | Renounce | `renounce` |

Order uses `order` and Veil uses `underworld`. These faction IDs and the two Swordsman ability IDs remain stable for protocol and asset compatibility. The Shrine Maiden uses `divinate` for Divine and `purify` for Ward. The `treasuryMode` flag enables Riot mode and `riot` indicates an empty treasury.

| General action | ID | Availability |
| --- | --- | --- |
| Earn | `earn` | Normal play |
| Purge | `purge` | Normal play |
| Loot | `loot` | During Riot |
| Overthrow | `overthrow` | During Riot |

Income is the automatic payment at the beginning of a turn. Earn is the player's selected action. Their names and identifiers describe separate events.

The shared portrait resolver uses existing faction emblems for the two expansion roles. Base portrait paths follow `/assets/portraits/<roleId>.jpg`. JavaScript identifiers use lower camel case. CSS files and ordinary filenames use kebab case. Japanese appears in localized content and display labels.

The action socket event carries `{action, targetId}`. A counter event carries the claiming role's ID in `{counter}`. Intrigue concealment uses `intrigueReveal`. Public disclosure from a discovered card uses `sharePrivateIntel`.
