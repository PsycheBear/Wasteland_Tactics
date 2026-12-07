# Shelter character art pass, version 2

**Current runtime:** [Version7 painted roster](../PAINTED_ROSTER_V7.md), approved by the user after the Piper comparison. All39 identities use painted2.5D characters in the3DVault. Ten new transparent atlases are saved in `public/models/illustrated/roster-*-v7.png`; approved Piper is reused. Built-in ImageGen prompts and original source paths: [SetA](imagegen-roster-a-v7.json), [SetB](imagegen-roster-b-v7.json), [SetC](imagegen-roster-c-v7.json). Earlier passes below are retained as history.

Created on 2026-11-20 using the built-in `image_gen` tool. The complete prompts are preserved in [imagegen-prompts-v2.json](imagegen-prompts-v2.json).

## Generated assets

- [Character modeling sheet](shelter-character-sheet-v2.png), 1536 × 1024: vault suit, Brotherhood power armor, and Minutemen coat silhouettes in front/rear three-quarter views.
- [Runtime material atlas](../../public/models/textures/shelter-material-atlas-v2.png), 1774 × 887: eight grayscale surfaces that retain the roster's faction colors when applied to 3D materials.

The sheet guides the articulated mesh geometry. It is not a substitute for the character mesh. The atlas supplies actual garment, armor, leather, boot, fur, scale, and synthetic surface details. Faces, eyes, hair, and insignia remain geometric, with flat colors for readability at board scale.

The visual direction remains Fallout Shelter: expressive illustrated faces, compact figures, warm flat colors, bold contours, and simple readable forms. The second pass replaces balloon-like torsos, eyes, shoulder armor, and boots with shaped jaws, small ink-like eyes, tapered clothing, beveled armor, segmented gloves, and flat soles.

## Atlas layout

All cells have equal dimensions in a four-column, two-row grid. UV selection uses an inset inside each cell to avoid neighboring-cell bleed.

| Row | Column 1 | Column 2 | Column 3 | Column 4 |
|---|---|---|---|---|
| Top | Fabric | Leather | Steel armor | Rubber/boots |
| Bottom | Fur | Scales | Synthetic cloth | Painted metal |

The atlas is a diffuse/detail color asset, not a normal map or a metallic/roughness map. It is served locally and included in the desktop bundle. The source images remain unmodified, and the previous preview remains available for comparison.

## Environment and playability pass, version 3

The [playability audit](../PLAYABILITY_AUDIT.md) adds a generated world atlas, an interface surface atlas and an illustrated launcher background. The world atlas covers sand, concrete, steel, rust, wood, painted metal, rubble and rubber. Character textures remain in use. All assets are local; image generation is not required at runtime. [Exact version 3 prompts](imagegen-prompts-v3.json).


## Vault 38 Shelter pass, version 4

The new [art direction](../SHELTER_ART_DIRECTION.md) replaces the open scrapyard presentation with a cutaway vault training room and updates the actual character silhouettes, camera and interface. The built-in `image_gen` tool generated [the rear wall](../../public/images/environments/vault-training-wall-v4.png), [command surface atlas](../../public/images/textures/shelter-command-panels-v4.png) and [cleaner character atlas](../../public/models/textures/shelter-material-atlas-v4.png). All are used in the runtime. [Exact version 4 prompts](imagegen-prompts-v4.json).


## Chibi geometry pass, version 5

The [v5 character pass](../SHELTER_ART_DIRECTION.md#version-5-stronger-chibi-proportions) exaggerates heads and shortens articulated bodies while preserving recognizable outfits and creature details. It reuses the version 4 ImageGen atlases; there is no new runtime texture set.


## Reference-matched Piper pilot, version 6

The user rejected the v5 sheet. The [v6 review](../ART_REVIEW_V6.md) returns to the existing illustrated Piper portrait and compares painted 2.5D with a separate sculpted 3D pilot. The built-in `image_gen` tool produced the [full-body Piper artwork](../../public/models/illustrated/piper-v6.png); [exact prompt](imagegen-prompts-v6.json). This is an isolated art study, not a roster replacement.
