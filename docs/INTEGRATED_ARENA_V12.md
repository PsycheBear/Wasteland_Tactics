# Integrated campaign board and bench, version 12

The supplied TFT arena reference informs the geometry: one rectangular battlefield, quiet hex seams, and a continuous row of rectangular reserves on its front edge. The Vault setting and approved Fallout Shelter-style painted roster remain in use.

## Presentation

- A shallow blue enamel and gold platform joins all 56 battle hexes to nine world-space reserve pads. Additional reserve capacity extends the platform without squeezing the slots.
- Reserve companions use the same animated painted models as deployed units. They remain idle, full-health and separate from combat targeting and effects.
- The aligned camera fits the battlefield, reserve floor and standing silhouettes together. Borderless mode remains the default; the optional Vault frame and camera controls remain available.
- Native bench controls follow the projected pads when zooming, orbiting and resizing. Selection, stars, equipment, dragging, context inspection and keyboard controls retain campaign authority. The tactical fallback uses contiguous rectangular pads.
- The recruitment shop sits directly below the combined scene, returning the previous separate bench row to the battlefield. The reserve count follows the projected platform.

Campaign retains its existing 14 legal deployment positions and level limit. The additional visible floor does not introduce new legal positions or change combat/economy rules. A shop merge now refreshes or clears the selected unit so its new UID reaches the native inspector, 3D highlight and deployment controls.

## Assets and implementation

This pass reuses the approved local [painted roster](PAINTED_ROSTER_V7.md) and ImageGen world atlas. It adds no generated raster assets. `campaignDeck.js` owns platform geometry, while `createArenaScene.js` owns actors, projection, camera and picking. `CampaignBench` supplies native interaction targets inside the arena viewport.

## Verification

Scene coverage checks all 56 caps, reserve platform bounds, expanded capacity, actual painted silhouettes, mesh identity through deployment/recall, reserve isolation during combat and ray-picked board-to-bench dragging at three hardware scales. React coverage checks the native overlay, loading accessibility, merge selection and deployment/recall. Browser review checks recruitment, selection, recall, deployment, combat and responsive layout.

`npx vitest run --maxWorkers=2` passes **848 tests across 44 files**. `npm run build` passes. Codex in-app browser review verified the 1280×720 desktop layout, the 390×844 responsive layout, all nine projected controls, native recruitment/deployment/recall and projection changes after zoom/reset. Full test and build logs are stored locally as `wt-v12-final-tests.log` and `wt-v12-build.log` in the user's temporary directory.
