# Campaign arena and recruitment dock, version 9

The campaign now follows the layout hierarchy in the supplied TFT references: the battlefield occupies the center, reserve companions stand along its lower edge, and a compact five-card recruitment shop sits underneath. Fallout Shelter artwork, blue enamel, cream panels, painted gold and Vault hardware remain the visual language.

## Layout and controls

- **Battlefield:** campaign camera framing keeps the full arena and actors in view through preparation and combat. Sage opponent tiles and thin hex seams distinguish the two halves; selecting a companion highlights legal placement cells. Quiet service bays extend the Vault into wide-screen margins. The tactical fallback fits both teams into the same central space.
- **Reserves:** full-body painted companions stand on floor plates in place of portrait cards. Selection, stars, equipped items and drag targets remain visible; names appear on hover or selection. Nine slots are the default, and augment-expanded capacity keeps its true count with horizontal scrolling.
- **Shop:** five landscape cards use large character art, traits over the illustration, and a name-and-Caps footer. Tier colors distinguish costs. Recruited slots become recessed Vault shutters. Buy XP and Refresh remain stacked on the left, with Fight and Sell on the right; the top rail shows level, XP, shop odds, Caps and lock state.
- **Surrounding information:** traits and loose equipment sit beside the arena, with player standings and the selected companion inspector on the opposite side. Timer and health move into the compact top status bar. The combat clock reads the combat tick store directly so its updates do not rerender the full shop.

`CampaignShop.jsx`, `CampaignBench.jsx` and `CampaignLayout.css` isolate the new presentation from legacy card styling. Campaign retains purchase, selection, drag, equipment, pool, upgrade and save authority. Existing keyboard purchasing, deployment actions, right-click inspection, item dragging and selling remain available.

## Artwork

The shop and reserve bench reuse the approved [painted roster](PAINTED_ROSTER_V7.md), including its locally stored ImageGen artwork. Human shop art uses an upper-body crop; creatures retain their full silhouette. Reserve figures use full-body source bounds. No generation service or additional raster assets are required to play.

Each atlas-backed SVG applies a unique source-space `clipPath` to its bitmap. The clipping rectangle uses the character's exact global atlas bounds, or the intended shop crop. This prevents neighboring characters from appearing in the unused gutters of an SVG with `preserveAspectRatio="meet"`; a viewBox and CSS overflow alone did not provide that isolation. Original PNGs are unchanged.

## Rules and interaction fixes

Campaign still uses **14 legal deployment positions, two rows of seven**, and the current level still limits deployed squad size. The visible 3D floor and its surrounding room do not add legal positions. Shop odds, shared pools, costs, star merging and equipment recipes retain their existing rules.

The shop now has **one whole-shop lock in its upper-right rail**, following the user's correction to the TFT layout. There are no individual card locks. Locking preserves every remaining offer, including purchased empty slots, through automatic round refreshes. Buying from a locked shop remains available; the other offers stay held. Manual Refresh costs 2 bottlecaps, releases the lock and rolls all five slots. Unlocking alone changes no offers and costs nothing. The lock can be toggled during preparation or combat.

Run-save version 3 stores a single `shopLocked` boolean. Previous per-slot arrays migrate to a whole-shop lock if any entry is literally `true`; missing or malformed lock data defaults to unlocked. Loading a full supply snapshot preserves its held offers and pool reservations; new runs begin unlocked.

The whole-shop correction passes **867 tests across 44 files**, including real combat round transitions, purchased gaps, pool accounting, paid refresh, new-run reset and save migration. The production build passes. An isolated Codex-browser run bought Preston from a locked shop, finished a real fight and verified the same four remaining offers and sold slot in round 1-2. Manual Refresh replaced the offers, charged exactly 2 bottlecaps and unlocked the shop; Space toggled the single lock. The lock also fits a 390-pixel viewport. The browser recorded no errors, and the user's active run was not used for testing.

Hover previews now pass pointer input through to the companion underneath. A full-screen dismissal backdrop is created only for an intentionally opened sticky inspector. Sticky inspection remains interactive and preserves touch lore and outside-click dismissal. This fixes the native-click failure found while reviewing the tactical board.

The combat header clock reports the remaining combat time independently from the preparation countdown. Removing the duplicate in-scene combat progress bar also returns that space to the board.

## Validation

`npm run test:run -- --maxWorkers=2` passes **791 tests across 35 files**. Coverage includes card purchasing and locking, reserve selection and expanded capacity, exact SVG clipping and unique clip IDs, pointer and keyboard deployment, shared-pool and merge behavior, item equipment, saved-run handoffs, pause/resume, campaign camera framing, service-bay geometry, floor seams and placement highlights, the combat clock, hover-preview input and sticky touch inspection.

The full test log is saved locally as `wt-campaign-v9-tests.log` in the user's temporary directory. `npm run build` passes. Codex browser review checked 1920×1080 and 1280×720 desktop layouts and a 390×844 phone layout. The desktop arena, reserves and recruitment dock fit without document overflow; narrow layouts confine horizontal scrolling to reserve and shop tracks. Native browser interactions verified buying, recalling, deploying, selling, refreshing, equipping and saving a production preview checkpoint.
