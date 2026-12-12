# Vault 38 avatars and combatants

## Reference findings

[Riot's Tacticians Guide](https://support.riotgames.com/en-us/tft/account/tft-tacticians-guide/) separates player identity from combat power. A Tactician appears on the loading screen, in the arena and in the results. It can move and emote. Little Legends, Chibis and Unbound are types of Tactician. Several players can use the same look.

[Riot's introduction to Chibis](https://teamfighttactics.leagueoflegends.com/en-us/news/game-updates/introducing-chibi-champions/) explains why the name can be confusing. An avatar can resemble a champion and have its own animation or Boom. That cosmetic choice is separate from acquiring copies of a fighter during a match. [Riot's cosmetics overview](https://teamfighttactics.leagueoflegends.com/en-sg/news/game-updates/simplifying-cosmetics-tiering/) also treats arenas, portals and Booms as separate cosmetic categories.

[Riot's unit and shop notes](https://teamfighttactics.leagueoflegends.com/en-gb/news/game-updates/teamfight-tactics-patch-19-1/) describe how fielded champions, their stars, items, and units on the bench interact with the shop. The supplied screens with a Fight button and solo score are useful for planning a single-player campaign. [Riot's PvE mode notes](https://teamfighttactics.leagueoflegends.com/en-us/news/game-updates/teamfight-tactics-patch-14-17-notes/) describe Tocker's Trials as a separate PvE format. Vault 38 retains its existing campaign rules and simulated rivals.

## In Wasteland Tactics

- Choose Sparky, Rivet or Bix in the lobby. The choice persists locally as `wt_tactician` and follows the Overseer into loading, standings and the game-over summary. An unknown or old recruit ID falls back to Sparky.
- In Vault view, right-click open floor to move. Use the mascot button beside the match controls to emote or return to the sideline. Its bar shows the Overseer's level and remaining health.
- Right-click a fighter to inspect it. Its health, AP, item slots, star level, role and ability belong to that individual. Recruit with bottlecaps, deploy from the bench, and lock the entire shop to hold remaining offers.
- Turn off Auto-Fight in settings for unlimited planning. The infinity symbol indicates that Fight will start the next encounter. This preference does not affect round resolution.
- The cosmetic roster and atlas live outside `UNIT_DATABASE`. The mascot is projected from an independent point on the floor and cannot receive a combat event or occupy a deployment hex. Ghost player icons may repeat.
- Campaign animation follows the simulation's target selection. Visual steps toward opponents leave the combat engine's logical formation intact. The Battle Lab and saved replays continue to use their own recorded positions.

## Verification

Run `npm run test:run` and `npm run build`. Focused coverage includes `tactician.test.jsx`, `launchFlow.test.jsx`, `campaignMovement.test.js` and `campaignTimer.test.jsx`. The original art prompts and atlas details are in [the art folder](art/).
