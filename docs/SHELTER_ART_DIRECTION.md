# Vault 38 art direction

**Current art status:** the user approved the v6 painted Piper treatment and its expansion to everyone. The [v7 painted roster](PAINTED_ROSTER_V7.md) is the default for all 39 identities. The rejected vinyl-like procedural figures are retained only as an explicit developer option.

The target is a Fallout-universe auto-battler presented with Fallout Shelter's friendly illustrated language: expressive dwellers, readable costumes and a cutaway vault room. It should read as a game inside a vault before the player reads a label.

## Visual rules

- Use warm cream, blue enamel, painted mustard yellow, sage and dark ink. Faction costume colors remain distinct.
- Use illustrated 2.5D characters inside the 3D Vault: expressive ink faces, adult cartoon proportions, flowing silhouettes, recognizable costume and equipment, and muted flat shadows. Keep the painted face turned toward the camera.
- Frame the battlefield as a cutaway training room: thick structural edges, a cog door, pipes, caged lamps, a terminal and a workbench. All raised props stay outside playable hexes.
- Keep artwork broad, cel-painted and low in surface noise. Prefer painted wear to photographic grunge. Avoid neon cyber-terminal effects.
- Use paper panels, enamel-blue frames and gold controls. Text and hit targets remain native UI; artwork must not replace controls or obscure the board.

## Version 4 implementation

The scene uses real geometry for the deck, structural frame, pipes, lamps and workstations. The generated rear wall is one vertical illustrated surface with its original aspect ratio. The camera is more frontal so dwellers' expressions read clearly.

Character contours are rounded and normalized to Babylon's front-face convention. Cloth limbs use tapered capsules; heads, ears, noses, hands and boots have fuller silhouettes. The eight-family character atlas supplies restrained painted detail while palette compensation preserves costume colors.

Campaign, Battle Lab, Practice and Loadout Lab share cream paper, blue enamel and gold surfaces. Settings, tutorial, rewards and confirmation dialogs follow the same contrast rules. The launcher's new Vault 38 briefing introduces the setting.

## Generated assets and provenance

All three assets were generated with the built-in `image_gen` tool. No generation service or API key is required when playing. [Exact prompts](art/imagegen-prompts-v4.json).

| Asset | Runtime path | Use |
|---|---|---|
| Vault wall | `public/images/environments/vault-training-wall-v4.png` | Illustrated cog door and vault wall behind the board |
| Command surfaces | `public/images/textures/shelter-command-panels-v4.png` | Four-cell paper, enamel-blue, sage and dark-blue UI atlas |
| Character materials | `public/models/textures/shelter-material-atlas-v4.png` | Eight-cell clothing, armor, leather, rubber, fur, scales and synthetic atlas |

Original generated files are retained, and earlier art passes remain available. Character geometry is procedural; these textures do not turn a flat image into a rigged mesh. The local GLB replacement pipeline remains available for authored models.

Battle Lab links can specify `?view=3d#lab` or `?view=flat#lab` to open the intended arena presentation directly.


## Verification

728 tests pass in 25 files, and the production web build passes. Geometry checks cover model silhouettes and outward-facing caps, resource disposal, room/number framing in full and campaign preparation views, unobstructed hexes, and picking across three hardware scales. Browser visual review caught and corrected a white wall caused by additive emissive color, then verified the illustrated vault wall and shared cream/blue interface in the actual 3D scene. The earlier browser session still blocked automated input; this pass does not claim a fresh end-to-end campaign playthrough. Existing campaign saves were left intact.


## Version 5: stronger chibi proportions

Human figures now read at roughly 2.2 heads tall, with a larger round head, shorter stocky torso and limbs, and broader hands and boots. The deformation is baked into articulated mesh pieces so joints and weapon grips still animate consistently. Headwear is kept within neighboring-hex clearance at three stars. Dogmeat and the robot dog have larger heads and chunkier paws; the Deathclaw keeps its horns and claws on a shorter silhouette.

World health bars follow the highest point of the current pose, including headwear and raised hands. Selection rings are rounder and remain within the hex. Shop and bench portraits have softer cream mats while retaining the previous slot dimensions.

The version 4 generated textures and Vault room are reused. An optional new modeling-reference generation was rejected by ImageGen and produced no asset; the actual v5 meshes were refined and checked directly instead. No new raster assets are required for this pass.

733 tests pass in 25 files and the production build passes. Browser controls responded again during this pass, allowing a 100-battle simulation and animated replay, plus campaign entry, purchasing, a two-star upgrade, direct deployment, save, the in-game menu confirmation, and Continue restoration to be checked on a separate local test origin. The deployed chibi squad then won the first PvE battle at full health and received its round rewards.
