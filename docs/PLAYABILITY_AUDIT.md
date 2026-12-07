# Playability audit — 2026-11-20

The live browser showed five purchased reserves, no deployed units, and repeated “No units on board” messages. The earlier checks did not adequately exercise reserve dragging, first-click selection after a drag, modal pause, or the constrained campaign layout.

## Confirmed findings and fixes

| Area | Failure | Correction |
|---|---|---|
| Deployment | 56 visible hexes but only 14 accepted in campaign preparation; selected reserves and valid targets were unclear. | Player-half framing, labeled legal cells, placement highlights, reserve names, Deploy to board and Return to bench. |
| Post-drag click | After dragging a reserve to the canvas, the next intentional unit click was ignored. | Ignore only the drag's own click; reset suppression on a new pointer or keyboard gesture. Reproduced and verified in the browser. |
| Canvas interaction | Canceled/outside drags could leave ghosts; drops used an old movement sample. Coordinates were reversed. | Capture/cancel/blur/removal cleanup, release-coordinate picks, normalized native taps and camera-facing labels. |
| Layout | The canvas exceeded its parent, overlapped the bench/shop and clipped controls behind ancestor/footer bars. | Document flow, bounded canvas, usable shop/bench controls, scrollable side panels and footer clearance. |
| Entry | Boot text rejected input until the entire sequence and an extra delay finished. | A visible entry button and Enter/Space/Escape work immediately. |
| Pause | Combat ignored pause; rounds advanced behind Settings. | Manual pause and blocking dialogs freeze prep, combat, boss launch and post-round delays; new-session tutorial pause synchronizes on every commit. |
| Menu exit | Native browser confirmation blocked the Codex tab during Settings → MENU. | Accessible in-game confirmation with cancel, Escape, focus handling and checkpoint preservation. |
| Lifecycle | Delayed boss launch, round resolution and autosave could affect a restarted or unmounted run. | Abort-controlled sessions and cancellable, pause-aware delays. |
| Duration | Campaign fights ended at 15 seconds despite larger health pools and delayed attacks/casts. | A consistent 60-second limit and progress display. |
| Economy | Side effects in React state updaters could roll shops/rewards twice under StrictMode. | Transactions resolve once against current refs before committing state. |
| Equipment | Full slots blocked valid recipes, recovered completed items were invisible, and stale selection could grant missing gear. | Recipe checks before capacity checks, usable completed-item buttons, and inventory validation. |
| Upgrades | Merges lost gear, rejected valid full-bench board upgrades, or counted deployed copies during reserve-only combat merges. | Shared gear-preserving merge transaction, returned overflow, valid full-bench upgrades, and combat-only reserve accounting. |
| Saves | Menu deleted checkpoints; shop reservations, opponents and permanent scaling were omitted, leaking supply on Continue. | Menu preserves saves; shop, opponents, draft state, supply and scaling round-trip. Legacy saves rebuild missing supply data from known holdings once. |
| Rendering | Props intruded into placement areas; initial texture/shader loading looked like a blank arena. | Props moved outside active hexes, static batches merged, and a visible preparation status. Hidden tactical DOM no longer receives 3D effects. |

## Generated textures

Created with built-in ImageGen and copied into the repository. [Exact prompts](art/imagegen-prompts-v3.json).

- [World atlas](../public/models/textures/wasteland-world-atlas-v3.png): sand, concrete, steel, rust, wood, painted metal, rubble and rubber; applied to terrain and props.
- [Interface surfaces](../public/images/textures/command-panels-v3.png): navy, charcoal, paper and steel cells; dark/steel cells supply readable panel/control backgrounds.
- [Commonwealth menu](../public/images/environments/commonwealth-menu-v3.png): a Shelter-style launcher environment.
- The existing [character atlas](../public/models/textures/shelter-material-atlas-v2.png) remains in use for eight character surface families. Faces and functional indicators remain clean geometric/flat elements.

## Validation

**721 tests pass in 24 files; the production web build passes.** Coverage includes real-engine modal pause, aborted sessions, supply conservation, gear-preserving upgrade chains, save/Menu/Continue, boss skip, and pointer/keyboard input after an actual reserve drag. Real projection/ray tests exercise every legal campaign cell at three hardware scales.

Codex browser checks covered immediate entry, buying, click/direct/drag deployment, recall, first post-drag selection, equipment, PvE and PvP combat, the first Lucky 38 reward and pause/resume. The production preview also restored the original five reserves and five caps and successfully deployed Glory. Combat stayed at 60 seconds while Settings was open, then resumed afterward. The user's original reserve/caps checkpoint was saved; destructive test runs used a separate local origin.

The final source replaces the blocking native menu confirmation and compacts desktop scouting so the whole shop fits above the footer. During that last check, the Codex browser stopped accepting input after the earlier native prompt; a fresh tab loaded the final production menu, but the new menu confirmation was verified by regression tests rather than a completed final browser interaction. Temporary viewport overrides were reset. The isolated development server was stopped; the requested play preview remains on port 4173.

Character geometry remains procedural with generated surface artwork. Boss/creep silhouettes still reuse roster models, and campaign/lab simulation differences remain documented. An already-running desktop binary was left untouched; this audit's release verification targets the browser preview.


## Follow-up browser verification with the chibi pass

The earlier input blockage cleared. On a separate local origin, the actual browser completed a 100-battle lab run and animated replay, then entered Campaign, bought Dogmeat and Cait plus three Ronnie Shaw copies, upgraded Ronnie to two stars, and deployed all three units. Save → in-game menu confirmation → Continue restored the squad and four caps. The first PvE battle then completed in victory at 100 HP, advanced to 1-2, awarded caps and dropped a Fusion Core. This closes the previous final-menu-interaction verification gap. The user's original campaign checkpoint was not used for these tests.
