# Campaign room and combat presentation, version 10

Campaign opens as a continuous Vault training room, with a frontal camera and painted companions that react to the combat events. The existing approved ImageGen artwork remains the source for all 39 illustrated roster identities. The game still renders these characters as camera-facing 2.5D layers inside the 3D environment.

## Borderless campaign room

**Borderless view** is on by default. Its campaign-only toggle removes the raised arena frame and restores it on demand. The preference persists in `wt_campaign_borderless`, separately from campaign saves; unavailable browser storage does not prevent the toggle from working. Turning it off restores the framed Vault presentation and free orbit. Battle Lab and Character Gallery keep their existing camera behavior.

The borderless camera faces the room directly, with yaw fixed at `Math.PI / 2` and a default beta of `1.18`. Its shallow adjustment range preserves the Shelter cutaway perspective. Scroll, zoom buttons, inspection and Reset view remain available. Changing between preparation and combat does not select a different camera preset.

A continuous concrete floor shares the training tiles' existing atlas material. Each of its 750 patches retains UVs inside the concrete atlas cell; merging the patches produces a single floor mesh rather than one draw per patch. The floor sits at Y `0.163`, immediately beneath the tile caps at `0.165`, concealing their extrusion sides. It is not pickable. Team rings, hover highlights and the tile surfaces remain above it.

Camera fitting reserves all 56 visible arena tiles and the roster's measured standing height plus HUD clearance. It retains the maximum measured clearance as characters fall or leave, avoiding zoom changes caused by shrinking death poses. Borderless fitting allows decorative rear-wall art to crop. Framed campaign fitting still reserves the central Vault number. Service bays continue the room into wide viewport margins.

The visible floor does not change deployment rules: campaign still has **14 legal cells**, two rows of seven. Opponent tint, subtle hex seams and legal-cell highlights distinguish the playable halves and placement targets.

## Combat poses and effects

`actorCombatPresentation` derives attack, hit and death timing from the selected combat time and the applicable events, including campaign render events and lab replay events. Effective combat range determines melee or ranged presentation, even when the painted prop suggests another weapon. Revives clear earlier attack and death state, and future events do not affect an earlier replay frame.

The shared painted motion sampler provides weapon-dependent windup, recoil, recovery, melee lunge, bite and slam motion, plus hit reactions and defeat poses. Medical, sonic and radiation profiles use their own restrained attack motion. Ranged and melee profiles follow the same authoritative outcome; these animations do not apply damage or choose targets.

Weapon effects use small local geometry and shared materials. Ranged attacks show a muzzle flash, tracer and impact; energy, support and explosive attacks have distinct treatments. Automatic fire can repeat flashes during its short burst. Melee attacks show a slash and impact instead of a bullet tracer. A model muzzle anchor is used when available, with a painted hand/weapon estimate as fallback. Death effects add a ground pulse and dust. Paired attack and damage records are deduplicated so one shot does not produce two effects.

Defeat motion follows the event's age and can vary with the killing weapon category. Live campaign and gallery actors retain an observed death start after a short event buffer expires. Rewinding, reviving or starting a new fight clears stale death state. Replay poses and effects are sampled from replay time, so seeking reconstructs the selected moment rather than continuing a previously accumulated pose.

Pause freezes the scene's motion clock as well as the game clock. Movement interpolation, idle motion, attacks, falling bodies and effects stop advancing while paused. The existing meshes remain visible, and resuming continues from the paused presentation.

## Gallery and artwork limits

Open **Character Gallery** (`#art-review`) to select any of the 39 painted characters and try **Attack** or **Death**, alongside Idle, Walk and Cast. Attack previews cycle without requiring a combat simulation. Every click on Death restarts its preview, including a second click while Death is already selected. The gallery does not write campaign or lab saves.

This update reuses the approved local ImageGen art and existing contour masks; it does not generate replacement characters or paint hidden limb pixels. The source illustrations contain fixed poses and grips. Animation moves the body and only the available safe layers, including authored whole arm/hand/weapon slices during combat, while keeping conservative seam handling elsewhere. It does not provide arbitrary hand poses, a fully painted hidden joint surface, or a volumetric character rig. Advanced aiming, new grips and larger independent limb movement will need additional authored artwork or joint fills.

## Validation

The focused board and presentation suite passes **47 tests across five files**. It covers borderless persistence, reversible framing, concrete atlas UV bounds and floor height, viewport-edge floor coverage, all 56 tiles, tall actor/HUD clearance, stable framing after death or removal, legal-cell picking, and unchanged non-campaign views.

The final full suite passes **816 tests across 39 files** (`npm run test:run -- --maxWorkers=2`); `npm run build` passes. Integration coverage includes independent event-relative attacks, real campaign callbacks and dual-range weapon sounds, arm-attached muzzle effects, melee strikes without bullets, periodic damage without extra shots, grounded corpse bounds and fades across all 39 characters, pause/resume, replay seeking, revive/re-kill timing and repeatable gallery death previews.

Codex in-app browser review verified live mixed-weapon campaign combat, visible muzzle flashes and tracers, defeat cleanup, raised weapon arms with intact supporting silhouettes, gallery death/replay, and the production borderless toggle. The final playable production preview remains at `http://localhost:4173/Wasteland_Tactics/#campaign`; the gallery is at `#art-review`.

Logs are `wt-motion-v10-tests.log`, `wt-motion-v10-build.log`, and `wt-campaign-board-v10-tests.log` in the user's temporary directory. Existing artwork provenance and mask details remain documented in [Painted roster, version 7](PAINTED_ROSTER_V7.md); the recruitment dock and reserve layout are described in [Campaign layout, version 9](CAMPAIGN_LAYOUT_V9.md).
