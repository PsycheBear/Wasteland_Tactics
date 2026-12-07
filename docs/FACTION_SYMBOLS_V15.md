# Fallout faction symbols, version 15

All nine faction badges were audited against Fallout game imagery. The revised set keeps the approved Minutemen badge's navy enamel face, warm ivory graphic, slender brass hexagonal rim and transparent outer corners. Built-in ImageGen redraws the reference motifs in the game's Fallout Shelter art direction. The four combat-role badges retain their existing artwork.

| Faction | Reference identity | Correction |
| --- | --- | --- |
| Brotherhood | Brotherhood of Steel sword, three gears and swept wings | Restores the gears and the actual emblem arrangement. |
| Railroad | In-game flag's lantern with two crossed elliptical loops | Replaces the invented compass star and railway track. |
| Goodneighbor | The town's neon name sign and dogleg arrow | Replaces the invented hat-and-chevron crest. This is a location identifier, not a claim that the town has an official faction crest. |
| Minutemen | User-supplied flag: diagonal musket, opposing lightning bolt and three stars | Reuses the approved v14 artwork unchanged. |
| Institute | Human figure in an interrupted circular ring | Replaces the generic atom symbol with the Institute's emblem. |
| Cabot | Lorenzo's artifact crown | Uses an identifiable game artifact rather than a fabricated family coat of arms. No unique official family crest was verified. |
| Wastelander | Fallout 4 Lone Wanderer perk's departing traveler | Uses game-derived representative artwork. Wastelander is a broad roster category; no unique official faction emblem was verified. |
| Vault Dweller | Vault-Tec's central dot, circular ring and three bars on each side | Replaces the generic vault cog door with the Vault-Tec mark. |
| Atom Cats | Snarling cat head and cigarette from the Atom Cats patch | Replaces the invented cat-and-flame graphic. |

## Asset locations and exact prompts

Original generated PNGs are preserved unchanged in `public/images/traits/v15/{faction-id}.png`. Runtime copies are transparent 256×256 WebPs in the same directory, totaling **137,686 bytes** for all nine factions. The Minutemen PNG is an unchanged copy of the already approved v14 source. Resizing and format conversion use [prepare-faction-art.py](../scripts/prepare-faction-art.py); no image generation API or CLI fallback is used.

- [Brotherhood, Railroad and Institute: exact prompts, reference URLs and inspections](art/faction-generation-a-v15.json)
- [Goodneighbor, Vault-Tec and Atom Cats: exact prompts, reference URLs and inspections](art/faction-generation-b-v15.json)
- [Cabot, Wastelander and Minutemen reuse: prompts and provenance](art/faction-generation-c-v15.json)
- [Original hashes, dimensions and runtime sizes](art/faction-assets-v15.json)
- [Approved Minutemen flag prompt and original provenance](art/minutemen-flag-v14.json)

External reference images are research inputs, kept outside the public game-asset directory. They are not substituted for the generated badges. These images guide symbol identity; the badges are a styled adaptation rather than official Bethesda artwork.

`src/data/traits.js` supplies the revised faction images to the campaign sidebar, recruitment shop, unit inspectors, Battle Lab, scouting and terminal. The opponent roster also uses this shared data for its six matching faction identities, replacing its separate legacy SVG references; its icons now display at 20 pixels. Trait effects and thresholds are unchanged. Open `#trait-review` to inspect all nine factions and the four roles, including 24- and 18-pixel samples.

## Verification

The regression suite passes **850/850 tests across 44 files**. The campaign checks also pass **27/27** after the opponent icon wiring change. `npm run build` passes in **15.24 seconds**, with the existing Babylon chunk-size warning.

All nine original hashes and transparent 256×256 runtime files were verified. The approved Minutemen source is byte-identical to v14. Built-in ImageGen replaced the malformed Goodneighbor drafts with a fresh clean result; no manual masks or image edits were applied.

Production browser review verified all 27 faction images in the gallery: nine badges at 64, 24 and 18 pixels. All four role badges still load from v13. The 390-pixel layout fits without horizontal overflow. A campaign review verified the new 34-pixel Wastelander synergy badge, 18-pixel recruitment and companion-tooltip badges, and all six revised 20-pixel opponent icons. No browser errors were recorded. The production gallery is available locally at `http://localhost:4173/Wasteland_Tactics/?v=15#trait-review`.
