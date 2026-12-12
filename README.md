<div align="center">

<img src="assets/banner.svg" alt="Wasteland Tactics" width="100%"/>

<br/>

[![Play Now](https://img.shields.io/badge/PLAY_NOW-0d0d08?style=for-the-badge&logo=githubpages&logoColor=00ff00&labelColor=0d0d08&color=00ff00)](https://psychebear.github.io/Wasteland_Tactics/)
[![Source](https://img.shields.io/badge/SOURCE-0d0d08?style=for-the-badge&logo=github&logoColor=ffb000&labelColor=0d0d08&color=ffb000)](https://github.com/PsycheBear/Wasteland_Tactics)

![React](https://img.shields.io/badge/React-18-00ff00?style=flat-square&labelColor=0d0d08&logo=react&logoColor=00ff00)
![Vite](https://img.shields.io/badge/Vite-6-ffb000?style=flat-square&labelColor=0d0d08&logo=vite&logoColor=ffb000)
![Tests](https://img.shields.io/badge/TESTS-867_passing-00ff00?style=flat-square&labelColor=0d0d08)
![Status](https://img.shields.io/badge/STATUS-OPERATIONAL-00ff00?style=flat-square&labelColor=0d0d08)

</div>

<img src="assets/divider.svg" alt="" width="100%"/>

```
> INCOMING TRANSMISSION FROM VAULT-OS v2.77 ...
> DECRYPTING ............................. [OK]
> WELCOME, OVERSEER.
```

Draft a squad of mutants, raiders, vault dwellers, and rogue robots. Manage your caps, slot together salvaged gear, and survive escalating waves of horrors crawling out of the wastes. Every fight runs on autopilot — your edge lives in the **draft, the synergies, and the build**.

<img src="assets/divider.svg" alt="" width="100%"/>

## <img src="assets/section.svg" alt="" width="20" align="center"/> PLAY

The published game is available on GitHub Pages:

### **<https://psychebear.github.io/Wasteland_Tactics/>**

Auto-deployed on every push to `Main` via [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml). No install, no setup — open the link and you're in. Saves are kept in your browser's localStorage.

The [Vault 38 art pass](docs/PAINTED_ROSTER_V7.md) brings a cutaway 3D vault arena, 39 painted 2.5D characters and a warm blue-and-gold command interface. Open **Character Gallery** to inspect the full roster and its poses.

The [illustrated orientation guide](docs/TUTORIAL_ART_V8.md) teaches all six campaign lessons with dedicated Fallout Shelter-style artwork, chapter navigation and responsive layouts. Open Settings → Replay Tutorial to review it during a run.

The [campaign layout pass](docs/CAMPAIGN_LAYOUT_V9.md) gives the battlefield more space, places painted reserve figures along its lower edge, and adds a compact TFT-style five-card shop in the Fallout Shelter palette. The existing campaign deployment and economy rules remain in place.

One **shop-wide lock** keeps the remaining recruitment offers between rounds. Refresh costs 2 bottlecaps, unlocks the shop and replaces all five offers. Older saves migrate automatically to the whole-shop setting.

The [combat presentation pass](docs/COMBAT_PRESENTATION_V10.md) adds a borderless Vault floor, weapon arm aiming and recoil, muzzle flashes, melee strikes, and grounded death fades. Open Character Gallery to preview Attack and Death for all 39 painted characters.

The [Vault perk cards](docs/PERK_CARDS_V11.md) give all 23 augments dedicated Shelter-style illustrations in a three-card blue-and-gold chooser. Open `#perk-review` to browse the full collection.

The [integrated arena and bench](docs/INTEGRATED_ARENA_V12.md) places reserve companions on nine rectangular pads in the same 3D scene as the battlefield. The connected Vault platform, aligned camera and native selection/drag controls follow the supplied TFT board reference.

The [trait badge collection](docs/TRAIT_BADGES_V13.md) replaces all 13 faction and role symbols with individual ImageGen emblems, clearer sidebar counts and threshold ladders. Open `#trait-review` to browse every badge at large and small sizes.

The [item illustration pass](docs/ITEM_ART_V14.md) gives all 32 components and crafted items dedicated Fallout Shelter-style equipment art, larger inventory icons and a searchable supply catalog at `#item-review`. Inspect effects and two-component recipes, or follow an ingredient back to its component. The Minutemen badge now follows the supplied three-star flag.

The [faction symbol audit](docs/FACTION_SYMBOLS_V15.md) aligns all nine faction badges with Fallout emblems and recognizable game imagery, including the Railroad lantern, Institute human figure, Brotherhood gears and Vault-Tec mark. The badges keep the Fallout Shelter palette and framing. Cabot and Wastelander use documented representative game motifs where no official faction emblem was verified.

On the Vault 38 home screen, choose **Play** to start or continue a campaign. Choose **Practice** in the Play lobby to rehearse a shop round without spending campaign caps.

| Home menu | What opens |
|---|---|
| **Collection** | Four illustrated field guides covering characters, factions and roles, items, and perks. |
| **Team Planner** | Build and test two squads. Select a unit to analyze its equipment in Loadout Lab. |
| **Store** | Browse cosmetics and spend saved bottlecaps. The recruitment shop stays inside the game. |
| **Loadouts** | Choose your Tactician, board, theme and effects. Your Tactician is the avatar beside the board and occupies no squad slot. |
| **Leaderboard** | Review your ten highest completed campaign scores in this browser. Tied rounds share a rank. |

### Team Planner

An independent tactical sandbox inspired by [NoxuTFT's simulator](https://noxutft.com/tft-simulator):

- Build two squads on connected 7-column hex boards, with up to eight unique units per side.
- Start with the four-on-four First Contact matchup, choose another preset, or select Empty boards. Your planner saves separately from your campaign.
- Click a unit and an empty hex to move it; drag onto another unit to swap. Use the inspector to upgrade or remove equipment.
- Run 25, 100, or 250 seeded battles in a Web Worker, keeping the interface responsive.
- Compare win/draw rates and per-unit physical, energy, and true damage, healing, damage taken, and eliminations.
- Play, pause, restart, change speed, or scrub a representative battle. Edit the squads and compare against the previous run.
- Share or import a validated matchup link containing both squads, positions, equipment, stars, and seed. Lab edits save automatically in this browser.

The lab uses the game's roster, item definitions, and trait thresholds, with an independent hex combat engine. Abilities and secondary passives are approximations; campaign augments, bosses, economy, and permanent round growth are excluded. Reported win rates describe the simulated trials and are **not calibrated campaign forecasts**. The same setup, seed, and battle count reproduce the same result.

The [overhaul reference notes](docs/OVERHAUL_REFERENCES.md) explain how PrismaTactics and TFTSimulator.app informed shop practice, saved scenarios, timed drills, arena improvements, and loadout analysis.

### Practice Room and Loadout Lab

Practice is available under **Play**. Open **Loadout Lab** from **Team Planner**, or choose **Analyze this loadout** on a selected unit.

| Mode | What to do |
|---|---|
| **Team Planner** | Edit two squads, run repeated seeded fights, and inspect a seekable 3D replay with articulated characters, movement, projectiles, cast states, HP, and mana. Switch to Tactical view for a flat board. |
| **Practice** | Rehearse a shop transition with caps, XP, a nine-slot bench, finite shared unit pools, automatic upgrades, equipment crafting, and a configurable clock. |
| **Loadout Lab** | Compare two loadouts and an unequipped control against configurable stationary targets. Rank extra items or replacements and inspect damage, DPS, mana, cast markers, and fixed-time samples. |
| **Campaign** | Play the survival run, use configurable purchasing shortcuts, and copy a saved preparation squad into Team Planner. |
| **Character Gallery** | Inspect all 39 painted characters beside their portraits, with pose and camera controls. |

Practice includes three starting scenarios, target-unit highlights, contested pool controls, configurable keys, spending/upgrade/missed-target review, validated share links, and exact scenario restart including the shop's random state. Finished drills freeze gameplay until a new starting scenario is loaded or configured. **Save starting scenario** captures a repeatable baseline; **Restart scenario** restores it. Practice keys default to **1–5** to buy, **D** to reroll, **F** for XP, and **E** to sell the selected unit.

Use **Test squad in Team Planner** to copy a practice deployment, or select a lab unit and choose **Analyze this loadout**. Benchmark results can send the selected loadout back to Team Planner. The lab keeps the strongest copy of each unit and accepts up to eight unique units. Experiment JSON exports include both loadouts, target settings, random seed, and candidate items; each experiment includes the same trial seeds for every loadout.

Campaign shortcuts use the same buy/reroll/XP/sell defaults, plus **Space** to fight and **T** for the terminal. Change them in Settings. Form fields, native button activation, and browser shortcuts retain their normal keyboard behavior. **Analyze squad** saves the current preparation checkpoint before copying it to the lab.

Combat now shares mitigation, star scaling, mana policy, attack windup, delayed repeatable casts, mana lock, and recovery helpers across the campaign and lab. The campaign runs at 100 ms and the lab at 50 ms; ability implementations, movement, augments, and bosses retain mode-specific behavior. Benchmark targets replenish HP and do not retaliate, so damage rankings do not measure defensive-item value or campaign win probability.

Save keys remain separate: `wt_save` for the campaign, `wt_battle_lab_v1` for matchups, `wt_practice_v1` for scenarios, and `wt_benchmark_v1` for experiments. The new mode files are lazy-loaded; battle batches and equipment sweeps run in module workers.

Development: `npm run dev`, then open the printed local URL. `npm run test:run` checks the campaign, lab engine, share codec, and editing/replay flows; `npm run build` also bundles the simulation worker. This checkout does not publish until its changes are pushed through the existing Pages workflow.

### Shelter-style 3D and Windows desktop

Team Planner, Practice, and Campaign now default to a real Babylon.js 3D arena. The 39 painted roster identities ship as 2.5D cutouts by default (procedural articulated Shelter meshes remain available for gallery/tests). Dogmeat, Robot Dog, and Deathclaw have distinct creature treatments. Camera orbit/zoom, model picking/dragging, health/AP bars, attack/cast/death poses, projectiles, shadows, and world props share the authoritative game state. Tactical view remains available for keyboard placement or devices without WebGL.

Campaign creeps and bosses currently reuse suitable roster silhouettes; dedicated boss/creep sculpts and production artist-authored rigs remain future art work. The [local GLB pipeline](docs/3D_ASSETS.md) allows individual characters to be replaced by animated glTF 2.0 assets without rewriting game rules. Default characters and rendering work without remote asset services. Dual campaign vs lab combat engines and their shared rules are documented in [COMBAT_ENGINE_PARITY.md](docs/COMBAT_ENGINE_PARITY.md).

The [image-generated second art pass](docs/art/README.md) sharpens faces, clothing, power armor, boots, and weapons using a generated modeling sheet. A bundled eight-surface texture atlas adds illustrated stitching, leather, metal panels, fur, and scales to the actual meshes while preserving faction colors. The source images and exact generation prompts are saved in the repository.

Select a character and choose **Inspect unit** for a closer view, then **Reset view** to return to the field. Camera framing and health/AP bars use the model's actual height, including hats and star scaling. Selection keeps facial outlines dark so small eyes and expressions remain readable.

The desktop stack is **Babylon.js + React inside Tauri's Rust shell**. This keeps the tested combat/economy systems and supports both Windows and the browser. Run `npm run tauri:dev` for desktop development, `npm run tauri:build -- --no-bundle` for `src-tauri/target/release/app.exe`, or `npm run tauri:build` to produce platform installers. A Rust toolchain and Tauri's platform prerequisites are required. The Vite base automatically switches between the packaged app root and the GitHub Pages repository path.

<img src="assets/divider.svg" alt="" width="100%"/>

## <img src="assets/section.svg" alt="" width="20" align="center"/> FEATURES

| | |
|---|---|
| **Unit Drafting** | 31 units in `UNIT_DATABASE` (39 painted identities) across 13 synergy traits — shared shop and star upgrades |
| **Synergy Engine** | Stack matching traits to unlock tiered buffs that warp the whole fight |
| **Item Crafting** | 7 components combine into 25 completed items — equip up to 3 per unit |
| **Augments** | 23 strategy-defining mutations (incl. companion-tied offers) with Vault perk card art |
| **Boss Encounters** | Escalating boss rounds with unique mechanics — culminating in Mothman's darkness shroud |
| **Difficulty Modes** | Easy / Normal / Hard / Survival — picks at run start, persists across reloads |
| **Smart Ghost AI** | PvP ghost squads use a synergy-aware scorer instead of random picks |
| **Auto-Combat** | Pip-Boy-styled animations, floating damage, status effects, ability flashes |
| **Lore Tooltips** | Hold **Shift** (or long-press on touch) over a unit to read its canon Fallout lore |
| **Profile Panel** | **Ctrl+Shift+P** — lifetime stats, error log, build export/import, replay viewer |
| **Replay System** | Last 5 fights persist; step through with prev/next or watch at 0.5×/1×/2× speed |
| **Persistent Saves** | Local-storage checkpoints — close the tab and pick up where you left off |
| **Mobile Ready** | Responsive 768px / 480px breakpoints; CRT scanlines disable on small screens |
| **Accessibility** | Pip-Boy-green `:focus-visible` rings, `prefers-reduced-motion` respected |

<img src="assets/divider.svg" alt="" width="100%"/>

## <img src="assets/section.svg" alt="" width="20" align="center"/> CONTROLS

| Input | Action |
|---|---|
| `Click` / `Tap` | Buy units, equip items, drag to board |
| `Shift` (hold) | Expand unit tooltip with lore blurb |
| `Long-press` (touch) | Same as Shift — expand tooltip |
| `Ctrl+Shift+P` | Open Profile Panel |
| `Tab` | Cycle focus across UI (Pip-Boy-green focus ring) |
| `Enter` / `Space` | Activate focused element |

<img src="assets/divider.svg" alt="" width="100%"/>

## <img src="assets/section.svg" alt="" width="20" align="center"/> TECH STACK

```
┌──────────────────────────────────────────────┐
│  Frontend ............... React 18           │
│  Bundler ................ Vite 6             │
│  Styles ................. CSS3 + Pip-Boy CRT │
│  Fonts .................. VT323, Share Tech  │
│  State .................. React hooks        │
│  Persistence ............ localStorage       │
│  Tests .................. Vitest + jsdom     │
│  Deploy ................. GitHub Actions     │
└──────────────────────────────────────────────┘
```

<img src="assets/divider.svg" alt="" width="100%"/>

## <img src="assets/section.svg" alt="" width="20" align="center"/> PROJECT LAYOUT

```
src/
├── main.jsx              # entry + ErrorBoundary + global error listeners
├── styles.css            # Pip-Boy theme, mobile breakpoints, focus rings
├── components/
│   ├── Game.jsx          # root coordinator
│   ├── UiComponents.jsx  # shared primitives (cards, tooltips, portraits)
│   ├── AugmentPicker.jsx
│   ├── BossIntro.jsx     # multi-frame crossfade for boss intros
│   ├── DifficultySelector.jsx
│   ├── ProfilePanel.jsx  # stats + replay + export/import
│   ├── ReplayViewer.jsx
│   └── Lucky38Carousel.jsx
├── hooks/
│   └── useSave.js        # localStorage + replay persistence
├── lib/
│   ├── logger.js         # ring-buffer error log
│   └── buildCodec.js     # base64 build export/import
├── data/
│   ├── units.js          # 31 unit defs + lore + portrait hooks
│   ├── traits.js         # 13 synergy traits (9 faction + 4 role)
│   ├── items.js          # 7 components + 25 completed items
│   ├── augments.js       # 23 round-reward augments (+ perk art)
│   ├── bosses.js         # boss encounters (including Mothman)
│   ├── difficulty.js     # 4 difficulty modes
│   ├── lore.js           # canon Fallout lore blurbs
│   └── constants.js
├── systems/
│   ├── combat.js         # auto-combat, ghost AI, shroud mechanic
│   └── audio.js          # SFX + music
└── test/
    ├── combat.test.js    # 39 tests on synergy, status, AI scorer
    ├── data.test.js      # 173 integrity tests across all data files
    └── setup.js
```

<img src="assets/divider.svg" alt="" width="100%"/>

## <img src="assets/section.svg" alt="" width="20" align="center"/> DEVELOPER NOTES

Want to hack on it? The play target is GitHub Pages, but the source is here to read, fork, or PR against.

```bash
git clone https://github.com/PsycheBear/Wasteland_Tactics.git
cd Wasteland_Tactics
npm install
npm run dev        # local dev server (HMR) — not the way to "play"
npm run test:run   # campaign + Team Planner tests
npm run build      # production bundle to dist/
```

Local dev needs Node ≥ 20.

<img src="assets/divider.svg" alt="" width="100%"/>

## <img src="assets/section.svg" alt="" width="20" align="center"/> CREDITS

Built by **[PsycheBear](https://github.com/PsycheBear)** with contributions from **[stachenuggets](https://github.com/stachenuggets)**.

```
> END TRANSMISSION
> WAR. WAR NEVER CHANGES.
```
