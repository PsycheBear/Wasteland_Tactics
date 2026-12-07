# Vault perk cards, version 11

The augment chooser uses three separate illustrated Vault perk cards over a dimmed game view. Blue enamel, painted gold corner braces, cream manual stock, numbered personnel labels and expressive Shelter-style illustrations replace the generic hex badges and large parchment dialog. Names, effects and controls remain native text and buttons.

## Generated artwork

Built-in `image_gen.imagegen` created four new atlas assets containing a distinct illustration for every one of the 23 offered perks. Each atlas is 1536×1024, arranged as three columns and two rows of 512×512 cells. The final cell of atlas D is intentionally empty. Generated PNG originals are copied unchanged into the project; WebP copies are encoding-only optimizations. The four runtime images total **949,110 bytes**. No generation service or API key is required to play.

| Atlas | Runtime asset | Unchanged original | Perks in row-major order |
|---|---|---|---|
| A | `public/images/perks/perks-a-v11.webp` | `perks-a-v11.png` beside it | Vault-Tec Training, Rad Resistance, Scavenger, Overclocked, Wasteland Hardened, Trigger Discipline |
| B | `public/images/perks/perks-b-v11.webp` | `perks-b-v11.png` beside it | Pack Rat, Arms Dealer, Fast Learner, Field Medic, Guerrilla Tactics, Fortified Position |
| C | `public/images/perks/perks-c-v11.webp` | `perks-c-v11.png` beside it | Nuka Addict, Economy of Scale, Lucky Find, High Roller, Mysterious Stranger, Hardened |
| D | `public/images/perks/perks-d-v11.webp` | `perks-d-v11.png` beside it | Trigger Discipline II, Vault Resilience, Combat Drug Habit, Robot Dog, FEV Cure Sample, empty |

Exact prompts, built-in generation output paths, hashes, source dimensions and visual audits are saved in [atlases A–B provenance](art/imagegen-perks-a-v11.json) and [atlases C–D provenance](art/imagegen-perks-b-v11.json). All four atlases were visually inspected. Some illustrations occupy more than the requested safety area, so the UI contains and clips the full square cell. It does not zoom into an interior crop.

`src/data/augmentArt.js` maps each perk ID to its artwork cell, category, illustration description and personnel number. `src/data/perkAtlases.json` records the actual image dimensions. These presentation records do not modify augment effects or saved-run data.

## Interaction

Campaign retains its existing `choice`, `onPick` and `availableAugments` contract. Each slot has three rerolls; replacements exclude the currently displayed perks. Choosing a card still runs Campaign's existing effect, grant or Robot Dog transform handler. The required choice cannot be dismissed into the game. The portal keeps the surface clear of legacy dialog styling and isolates keyboard focus while open.

The dedicated collection at `#perk-review` previews all 23 illustrations through eight three-card sets, including the Economy of Scale, Fast Learner and Field Medic trio from the supplied screenshot. Preview selection and rerolls do not apply perks to a saved campaign. Character Gallery links to this collection.

Field Medic's description now names the current **Medic** synergy rather than the retired Support label. Its healing multiplier is unchanged.

## Validation

The full suite passes **824 tests across 42 files** (`npm run test:run -- --maxWorkers=2`). Asset checks verify all offered perks have unique in-bounds cells, original PNG dimensions match runtime metadata, WebPs exist and remain within the runtime budget. Interaction coverage includes the original campaign offer/reroll contract, exhausted and unavailable replacements, native selection, controlled previews, exact SVG clip bounds, unique clip IDs, image failure fallback, mandatory modal focus/inert behavior and save isolation while browsing all 23 perks.

Codex in-app browser review verified the supplied Economy of Scale / Fast Learner / Field Medic trio, independent rerolls, native selection and the companion-perk set. At 1280×720, even the long Robot Dog copy and all rerolls fit without vertical overflow. At 390×844, cards stack and scroll to the final choice; rerolls remain reachable with no horizontal document overflow. The temporary viewport override was reset after checking.

`npm run build` passes. Validation logs are `wt-perks-v11-tests.log` and `wt-perks-v11-build.log` in the user's temporary directory.
