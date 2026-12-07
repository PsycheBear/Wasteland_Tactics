# Item illustrations, version 14

All **32 items—7 components and 25 crafted items—use individual built-in ImageGen illustrations**. Large recognizable Fallout equipment, thick charcoal contours, muted painted colors and an opaque petrol-blue backdrop give the inventory a consistent Fallout Shelter treatment. The brief follows the emphasis on readable item identity in Riot's [Items Regadgetized](https://teamfighttactics.leagueoflegends.com/en-us/news/game-updates/items-regadgetized/). Reference images inform the artwork; they are not shipped as item assets.

Stimpak and Super Stimpak have distinct single- and twin-barrel silhouettes. Fusion Core is a yellow industrial reactor cylinder; Plasma Core uses green energy and copper contacts. Power Armor Frame is an empty exposed scaffold. Item IDs, stats, effects and recipes remain defined by [items.js](../src/data/items.js).

## Catalog and game use

Open `#item-review` for the supply locker: all 32 illustrations at 80 pixels, a 96-pixel selected-item inspector, source effect descriptions and 40-pixel recipe ingredients. Selecting a card focuses the inspector and scrolls its details into view. Search includes names, effects and ingredients. **All gear**, **Components** and **Crafted gear** filters show the real 32 / 7 / 25 entries; ingredient buttons select the corresponding component. Catalog browsing keeps its own React state and does not write campaign or lab saves.

Campaign equipment slots use 24-pixel art and item tooltips use 20-pixel art. The same runtime files serve the catalog and game inventory.

The Minutemen badge also now matches the user's supplied flag: three stars, a diagonal musket and the opposing lightning bolt. The exact canonical reference path is retained in [flag provenance](art/minutemen-flag-v14.json). Its [unchanged PNG](../public/images/traits/v14/minutemen.png) and [transparent runtime WebP](../public/images/traits/v14/minutemen.webp) sit alongside the existing trait family.

## Originals, runtime assets and exact prompts

Original square PNGs are preserved unchanged in `public/images/items/v14/{id}.png`. Their 256×256 WebP siblings are the runtime assets, totaling **346,886 bytes** for all 32 items. The corrected Minutemen runtime badge adds **13,000 bytes**. [prepare-item-art.py](../scripts/prepare-item-art.py) performs Pillow size/format optimization only; generation uses the built-in tool, with no CLI fallback.

- [Asset manifest](art/item-assets-v14.json): every original/runtime path, original SHA-256, dimensions and runtime size.
- Exact generation prompts and source paths: [set A](art/item-generation-a-v14.json), [set B](art/item-generation-b-v14.json), [set C](art/item-generation-c-v14.json), [set D](art/item-generation-d-v14.json) and [set E](art/item-generation-e-v14.json). These records retain attempts and the selected final outputs.
- [Minutemen prompt and references](art/minutemen-flag-v14.json): the user flag and approved badge style inputs.

## Verification

Browser review verified all 32 catalog images loading at 80 pixels, 7 / 25 filtering, T-60 search, empty-result recovery, and the Gauss Rifle recipe leading through two Fusion Core ingredients to the component inspector. Selecting the final-row T-60 card brings its details into view. The 390-pixel mobile layout has no horizontal overflow. The corrected Minutemen emblem matches the supplied three-star design. In a campaign, equipping Scrap Metal on Piper while she carried a Fusion Core produced Ballistic Weave. After the missing item-key import was fixed, the terminal recipe view opened with 64 grid cells, 7 component columns and all 57 displayed icons loaded.

The full regression suite passes **850/850 tests across 44 files**, including the terminal-opening regression. `npm run build` passes in **14.05 seconds**, with the existing Babylon chunk-size warning. Production preview verified all **32/32 v14 WebP item illustrations** loaded, the T-60 inspector and recipe, and the corrected v14 Minutemen flag, with no browser errors.
