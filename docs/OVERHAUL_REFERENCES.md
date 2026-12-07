# Overhaul references

Research checked November 20, 2026. The references informed the implemented overhaul described below. Changes are in the local checkout and require the existing deployment workflow to publish.

## NoxuTFT: understand a fight

[Fight simulator](https://noxutft.com/tft-simulator#a=~vanguard-sentinel&b=~elderwood-aphelios)

The useful loop is to build two squads, equip them, run repeated fights, inspect per-unit damage, and watch a representative replay. The local Battle Lab now implements this workflow using Wasteland Tactics data and an independent experimental combat model.

The reference's calibration claims do not transfer to our engine. Our displayed probabilities describe our simulated trials.

## PrismaTactics: practice building the squad

[Official practice tool](https://prismatactics.com/practice-tool)

The live homepage returned Cloudflare error 526 in the Codex browser. Cloudflare reported that it could not validate the origin server's SSL certificate. Public creator announcements remain accessible.

Primary sources:

- [Original creator announcement](https://www.reddit.com/r/TeamfightTactics/comments/1p2as4c/i_made_a_3d_tft_practice_tool/): on-demand 3D rolldown practice, browser and downloadable versions, and shops intended to follow TFT odds and unlock rules.
- [Creator's Set 17 update](https://www.reddit.com/r/CompetitiveTFT/comments/1sa14hg/practice_set_17_rolldowns_in_your_browser/): saved starting scenarios, click-to-pick and drag/drop, team-builder imports, editable remaining champion copies, ping control, and a round timer.
- [Creator's major update](https://www.reddit.com/r/CompetitiveTFT/comments/1vbvq62/the_biggest_prismatactics_3d_simulator_update_yet/): improved 3D presentation, configurable buy keys for individual shop slots, and interface/performance work.
- [Creator-linked showcase](https://www.youtube.com/watch?v=6PI7PZWlXHY): an alternative reference while the website is unavailable. Video playback was not verified during this research.

## TFTSimulator.app: measure a loadout

[Darth Noob's TFT Simulator](https://tftsimulator.app/) · [Public source repository](https://github.com/carsonhu/tftsimulator)

The repository README describes comparing the marginal DPS gained from items, buffs, augments, and other unit modifiers. Its browser frontend and older Streamlit frontend use the simulator's Python sources. The public page exposes champion/star selection, target HP/armor/magic resistance, target count, bonus stats, global items/buffs, and row-to-plot comparisons. The page also states that some cast and attack-windup timings were measured from patch 18.5 replays.

The live app remained on its Python-runtime loading screen in the Codex browser during this check. The indexed official page and public repository were accessible; interactive calculation results were not verified.

Source-level observations:

- [`sim_core.py`](https://github.com/carsonhu/tftsimulator/blob/main/sim_core.py) copies a fixed champion/opponent setup when testing an extra item or buff. [`sim_entry.py`](https://github.com/carsonhu/tftsimulator/blob/main/sim_entry.py) includes an unequipped baseline and comparisons at several fight durations.
- [`champion.py`](https://github.com/carsonhu/tftsimulator/blob/main/champion.py) explicitly represents cast time, mana lockout, attack windup, and attack progress. This informed the new shared timing helpers and the lab's 50 ms combat step; Wasteland's durations are its own tuning.
- The reference's opponent is a damage dummy. A focused unit benchmark is a useful additional mode alongside our moving-squad simulation; its results would describe a different combat setup.

Useful adaptations for our game:

- **Controlled equipment comparisons.** Hold the unit, stars, target profile, and trial settings constant, then change one item or modifier. Show the absolute change and percentage change relative to the baseline.
- **Damage over time.** Plot cumulative damage and DPS across the fight, alongside attack and ability-cast events. This should explain ramping, burst windows, and repeated casts.
- **Explicit target profiles.** Separate assumptions about HP, defense, energy resistance, and target count so a loadout's result has clear context.
- **Timing verification.** Measure and test mana thresholds, attack windups, cast delays, and cooldown recovery against our own game. TFT's timing data and champion formulas are reference material; Wasteland units need their own mechanics and evidence.

## Implemented Wasteland overhaul

| Reference direction | Implementation |
|---|---|
| Repeatable transition scenarios | Practice Room saves board, bench, gear, caps, level/XP, pool, shop/random state, clock, and target units. A versioned, validated codec supports sharing, import, automatic saves, and exact baseline restart. |
| Shop and bench execution | Finite seeded shops, buying/selling, XP, deployment limits, full-bench combinations, crafting, dragging shop units onto hexes, and configurable purchasing hotkeys. Shared campaign roster, shop odds, pool sizes, and XP thresholds are reused. |
| Contested pool controls | Editable remaining-copy counts with held/shop/pool conservation checks, including import rejection for impossible supply. |
| Timed review | Budget and clock controls, target offers, spending, upgrades, active traits, missed target offers, and rolls per minute. Completed drills freeze gameplay. These review metrics are our implementation rather than a claim that Prisma shipped every metric. |
| Connected modes | Practice squads copy to blue in the Battle Lab; selected lab units open in Loadout Lab; benchmark loadouts return to the lab. Campaign preparation can save a checkpoint and copy its squad. Transfers consolidate duplicate species to the strongest copy and fit the lab's eight-unit limit. |
| Arena and controls | Real Babylon.js 3D arena across Lab, Practice, and Campaign; articulated Shelter-style characters for the 39 roster entries, camera orbit/zoom, mesh picking/dragging, terrain/props/shadows, seekable movement, projectiles, cast states, and HP/mana. Tactical view provides an alternate board and WebGL fallback. Campaign buying, economy, selected-unit selling, terminal, and fight shortcuts work and persist. |
| Loadout analysis | Shared-engine stationary-target benchmarks include an unequipped control, A/B loadouts, one-item rankings, configurable HP/defense/energy resistance/target count, repeated identical seed cohorts, damage/DPS/mana curves, cast markers, fixed-time tables, and experiment import/export. |
| Shared combat rules | Tested mitigation, star scaling, mana source policy, windup, delayed repeatable casts, mana lock, recovery, cancellation, and revival cleanup are used by the campaign and lab. Benchmarks call the lab engine rather than inventing another ability model. |

## Practical limits

The campaign uses a 100 ms step and the lab a 50 ms step. Ability handlers and secondary effects remain separate; campaign movement, augments, bosses, and permanent round growth are not reproduced in the lab. Reported matchup rates remain experimental. Benchmark dummies replenish HP without retaliation or takedown credit, so their damage output is not a survival or win-probability estimate.

Campaign, matchup, practice, and experiment saves retain separate storage formats. Runtime characters default to the painted 2.5D illustrated roster (`createShelterCharacter` → painted cutouts). Procedural articulated Shelter meshes remain available behind `characterStyle: 'procedural'` for gallery/tests and are not extracted TFT or Fallout assets. The Shelter direction is preserved through exaggerated heads, compact bodies, warm flat faction palettes, expressive faces, and dark outlines. Campaign creeps and bosses currently use roster model aliases, so their silhouettes are placeholders. Dedicated sculpts, authored skeletal clips, and final character polish remain art-production work; the [GLB replacement pipeline](3D_ASSETS.md) supports that work.

## 3D engine and desktop direction

Babylon.js 9.37.1 owns rendering and interaction; the existing tested simulation continues to own outcomes. The existing Tauri 2 shell supplies a Windows executable using Rust for the native host. A whole-language rewrite is unnecessary to obtain actual 3D geometry, animated models, shadows, picking, and desktop packaging. This preserves the browser version and avoids maintaining a second set of game rules.

The 3D modules load on demand. Painted cutouts and bundled procedural characters need no remote model requests. Optional local GLBs use independent animation/skeleton instances, deterministic seekable poses, bounded local paths, and scene-owned caches. Renderer teardown releases WebGL engines, observers, event listeners, character instances, and pending asset results. NullEngine tests exercise actual geometry, ray picking, replay seeking, deployment masks, resource disposal, and GLB parsing; UI tests exercise the separate accessible placement controls.

Technical references: [Babylon glTF support](https://doc.babylonjs.com/features/featuresDeepDive/importers/glTF/), [Babylon ES modules](https://doc.babylonjs.com/setup/frameworkPackages/es6Support/), and [Tauri with Vite](https://v2.tauri.app/start/frontend/vite/).
