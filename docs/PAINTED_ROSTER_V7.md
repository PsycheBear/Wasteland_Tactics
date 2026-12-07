# Painted roster, version 7

The user approved the painted 2.5D Piper treatment and requested the same treatment for everyone. All 39 UNIT_DATABASE identities now use camera-facing illustrated meshes in the existing 3D Vault. This includes Dogmeat, Robot Dog and Deathclaw. Campaign enemies and summons use the same painted roster through the existing model aliases.

The full-body artwork follows the approved Piper illustration: adult cartoon proportions, expressive ink faces, flowing silhouettes, muted flat colors and simple shadows. Each existing roster portrait supplied its character identity, hairstyle, costume and equipment. The older procedural figures and volumetric Piper experiment remain explicit developer options.

## Artwork and provenance

The built-in ImageGen tool generated ten transparent atlases with 38 new full-body characters. The approved [Piper image](../public/models/illustrated/piper-v6.png) is reused unchanged. All final PNGs are in [public/models/illustrated](../public/models/illustrated/). Original generated files remain in the Codex generated-images folder. No generation service or key is needed to play.

- [Set A prompts and sources](art/imagegen-roster-a-v7.json): Cade, Curie, Glory, Irma, MacCready, Magnolia, Moira, Preston, Ronnie, Sturges, Tom and Cait.
- [Set B prompts and sources](art/imagegen-roster-b-v7.json): Deacon, Nick, Fahrenheit, Hancock, Ingram, Mother Isolde, Pickman, Strong, Danse, Desdemona, Jack Cabot and Kellogg.
- [Set C final prompts and sources](art/imagegen-roster-c-v7.json): Madison Li, Sarah Lyon, Zeek, Cross, DiMA, Maxson, Shaun, Silver Shroud, Sole Survivor, Virgil, X6-88, Dogmeat, Deathclaw and Robot Dog.

The initial C2 output was rejected by ImageGen moderation and produced no asset. A subsequent unarmed character-sheet request succeeded; its exact prompt is retained separately and in the final Set C record. The resulting DiMA, Maxson, Shaun and Silver Shroud illustrations have empty hands.

## Runtime

`src/data/illustratedRoster.json` holds source dimensions, per-character atlas bounds, traced contours, pivots and parent links. `scripts/build-illustrated-roster.py` reproduces this metadata from unmodified PNGs and the fitted `docs/art/rig-*-v7.json` masks. Alpha192 removes faint generated edge haze; the original Piper keeps its approved sidecar. Long coats, carried equipment and creature anatomy have individual masks. New artwork uses whole-body motion plus restrained head gestures: world movement, walking bob, attack lunge, cast sway, hit and defeat. Limbs stay connected until hidden joint fills can be painted; browser review exposed gaps when the original full joint rotation was applied. This is limited layered animation with camera-facing artwork, without fully volumetric character bodies.

`illustratedRoster.js` validates local assets and makes painted art the default. Missing known identities fail clearly. `createArenaScene` does not replace painted characters with optional GLBs. Shared atlas materials, immutable contour preparation and per-scene GPU geometries keep repeated units from rebuilding the same buffers. Selection, picking, star scales, health bars, movement, combat and disposal use the existing scene lifecycle.

## Gallery

Open `#art-review` or **Character Gallery** in the command-center navigation. All 39 identities can be selected beside their original portraits, then inspected with idle, walk, attack and cast poses and three camera views. Piper also retains the separate sculpted experiment for comparison. The gallery does not write campaign or lab saves.

## Validation

Browser review opened every identity in the actual WebGL gallery with no console errors. Full-height snapshots are retained in the local visualization folder. Additional cast checks exposed and then verified the correction of Cross armor and Deathclaw joint gaps. A full16-unit lab setup completed25 seeded simulations (44%blue,56%red) and played its26.4-second representative replay, including movement, casts, summons and deaths. These checks used a separate development origin and did not overwrite the user's existing production-preview campaign save.

See [the metadata report](art/illustrated-roster-v7-validation.json) for atlas cells, traced bounds, source coverage and mesh-layer counts. Automated tests check every identity, source dimensions, UVs, star scales, independent seekable poses, sharing/disposal, GLB guards, gallery selection, picking and HUD placement. Final validation after the painted-body seam and gallery camera fixes: `npm run test:run` passed **764 tests across 29 files**; `npm run build` passed. The build retains the large Babylon chunk warning. Close gallery inspection clips nearby room fixtures and hides combat bars so orbiting cannot obscure the artwork.
