# Scene tester and bot table

Open the [scene tester](https://uramaku-development.up.railway.app/layouts/) to choose a layout, scene, player count, modes and season. Use reset to repeat a choice. Select Riot to test Enforce with [one coin short](https://uramaku-development.up.railway.app/layouts/?modes=riot&scene=enforce), [exact payment](https://uramaku-development.up.railway.app/layouts/?modes=riot&scene=enforcePay), [one influence left](https://uramaku-development.up.railway.app/layouts/?modes=riot&scene=enforceLast) or [Mei as the attacker](https://uramaku-development.up.railway.app/layouts/?modes=riot&scene=enforceCounter). In Winter, the examples use the higher Enforce payment.

## Bot table

Open [the bot table](https://uramaku-development.up.railway.app/layouts/bots.html). You play as Ren against Mei, Akira and Sora. The tab runs the same game rules, bot decisions and Table renderer as the multiplayer client. It never joins a room. The challenge timer is off.

## Playback

- **Next** advances one decision or moves from the end of a turn to the next player's income. At **Your move**, use the normal board controls.
- **Back** pauses playback. Earlier steps are read-only. **Next** replays recorded choices and draws until you catch up.
- **Auto** advances until you need to decide. It resumes after your decision. Opening the guide, opening setup or hiding the tab pauses playback.
- **Watch bots** gives your seat to a bot. Choose **Auto** to watch the whole match. **Take my seat** restores control at the next available decision.
- **New game** offers Classic, Factions and Riot, plus Shiki and Seasons when enabled on the server. Starting over, reloading or leaving the tab clears the replay.

## Reproduce a challenge

[Mei proves Lord](https://uramaku-development.up.railway.app/layouts/?example=proof) opens just after Akira challenges Tax. Go back to see the claim, then advance to see Mei choose a replacement deck and Akira lose an influence. The new influence stays private.

[Sora challenges Enforce](https://uramaku-development.up.railway.app/layouts/?example=enforce) opens with Sora declaring Extort. Choose **Counter**, claim **Magistrate**, then select **Next**. Sora challenges and loses the last opposing influence. The game ends immediately, without a replacement deck prompt.

To watch all seats with the expansion and all modes, open [Watch bots](https://uramaku-development.up.railway.app/layouts/?watch=1&modes=shiki,seasons,factions,riot) and select **Auto**.
