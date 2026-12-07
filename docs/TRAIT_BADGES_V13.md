# Trait badges, version 13

All nine factions and four combat roles now use individual transparent ImageGen illustrations. The design follows the clear silhouettes and consistent hexagonal framing in [Zach Roberson's TFT Fates trait-icon reference](https://mir-s3-cdn-cf.behance.net/project_modules/fs/38e47c115979795.60590d2670601.png), with the game's Fallout Shelter palette: petrol blue, warm ivory and a restrained brass rim. The TFT reference is not included as a game asset.

| Trait | Generated symbol |
| --- | --- |
| Brotherhood | Winged upright sword |
| Railroad | Compass star and rails |
| Goodneighbor | Tricorne hat and chevrons |
| Minutemen | Star and laser musket |
| Institute | Atomic orbits and nucleus |
| Cabot | Serum flask and psychic spark |
| Wastelander | Gas mask |
| Vault Dweller | Vault gear door |
| Atom Cats | Cat and curling flame |
| Vanguard | Protective shield |
| Sniper | Heavy gunsight |
| Caster | Hand and energy bolt |
| Medic | Medical cross and wings |

The campaign sidebar gives each badge 34 pixels, with a companion count and a threshold ladder. Recruitment cards use 18-pixel badges; the lab, inspectors, scouting and terminal use the same art. `#trait-review` shows all 13 traits with small-size samples and their actual thresholds. Character Gallery links to the collection.

The trait integration also fixes the campaign's hard-coded two-companion activation gate. Cabot and Atom Cats now activate at their existing defined threshold of one; ordinary two-member traits still require two unique characters. Duplicate copies continue to count once.

## Assets and exact prompts

Built-in `image_gen.imagegen` generated each badge separately. No API/CLI fallback was used. Original 1254×1254 transparent PNGs are preserved unchanged in `public/images/traits/v13/{trait-id}.png`. The 256×256 `.webp` siblings are runtime copies; all 13 total **184,638 bytes**. `scripts/prepare-trait-art.py` performs format/size optimization only and preserves alpha.

- [Brotherhood, Railroad, Minutemen and Institute prompts](art/trait-generation-a-v13.json)
- [Goodneighbor, Cabot, Wastelander and Vault Dweller prompts](art/trait-generation-b-v13.json)
- [Atom Cats and combat-role prompts](art/trait-generation-c-v13.json)
- [Source hashes, runtime sizes and optimization manifest](art/trait-assets-v13.json)

The shared brief specifies one large ivory silhouette, flat petrol-blue hex, thin brass rim, transparent exterior, confident retro contours, small-size legibility, and no text, scenery, tiny filigree or glossy 3D treatment. Exact per-image prompts are retained in the files above.

## Verification

`npx vitest run --maxWorkers=2` passes **849 tests across 44 files**, including a regression for both one-member factions. Browser review checks all 13 images, 34-pixel sidebar and 18-pixel shop usage, threshold display, gallery navigation and narrow layouts. Original PNG alpha and hashes are recorded; runtime copies retain transparency. Test/build logs are saved as `wt-traits-v13-tests.log` and `wt-traits-v13-build.log` in the user's temporary directory.
