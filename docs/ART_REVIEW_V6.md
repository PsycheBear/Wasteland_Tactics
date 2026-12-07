# Piper art-direction pilot

**Accepted direction:** the user subsequently approved painted 2.5D for everyone. The [v7 rollout](PAINTED_ROSTER_V7.md) supersedes the pending-choice status recorded below. The gallery now includes all39 identities; the sculpted Piper remains an optional comparison.

The user rejected the version 5 character sheet as unlike Fallout Shelter. Its block-shaped heads, raised spherical facial features, compressed bodies and individually outlined pieces read as vinyl figures. Technical test results did not establish visual acceptance. Do not expand that direction across the roster.

## References and goal

- The existing [Piper portrait](../public/images/units/piper/1.png) and [Sole Survivor portrait](../public/images/units/sole-survivor/1.png) show the intended drawn face, fluid silhouette, muted flat color and selective ink linework.
- [Bethesda's Fallout Shelter listing](https://store.steampowered.com/app/588430/Fallout_Shelter/) supplies the official game reference.
- Full-body proportions are an interpretation because the existing portraits end near the waist. A head-to-height ratio alone cannot define the style.

## Concrete comparison

Open `#art-review` to compare the reference with two isolated Piper treatments in the actual Babylon Vault scene:

1. **Painted 2.5D:** an illustrated, articulated character with traced silhouettes and shallow mesh depth. The visual rig turns toward the camera. This preserves the painted face and costume shapes; it is explicitly not a fully volumetric model.
2. **Sculpted 3D:** a separate, opt-in procedural pilot with curved lofted geometry, flat ink features, slimmer adult cartoon proportions and painted color shapes. It retains volume when orbiting, but it remains an experiment rather than an approved roster style.

The painted treatment is the closer visual match in the current browser comparison. The earlier request for fully 3D characters makes this a material art-direction choice. The review page does not change campaign saves, lab squads, the default Piper factory or the rest of the roster.

## Assets and implementation

- [Generated full-body Piper](../public/models/illustrated/piper-v6.png), 1000 × 1573 RGBA, created with built-in `image_gen` from the existing Piper portrait as an identity/style reference.
- [Exact generation prompt](art/imagegen-prompts-v6.json).
- [Parts sidecar](../public/models/illustrated/piper-v6.json): global image-pixel contours, pivots and parent links for twelve parts plus a small underlying fill layer. Pixel alpha was traced into mesh geometry; the source PNG was not edited.
- `illustratedCutout.js` uses one shared unlit RGBA texture, 13 articulated meshes and 3,236 triangles for this asset. The palette is sampled once, avoiding diffuse/emissive texture multiplication. Camera-facing orientation is opt-in.
- `illustratedPiper.js` supplies the independent volumetric pilot. `characters.js` only activates it through `characterStyle: 'illustrated-3d'`; the default roster is preserved.
- `Arena3D` accepts a synchronous optional model factory for the isolated review. Existing GLB loading remains the ordinary route when no custom factory provides a model.

The painted pilot demonstrates art direction, not a completed production character library. Hidden joint painting, equipment and more complete attack poses need an authored asset pass before a full roster rollout.

## Visual acceptance

Judge the actual rendered character beside the reference: drawn expression, adult cartoon proportions, recognizable cap/bob/scarf/coat silhouette, outer versus inner ink weight, restrained painted shadows, and readable perspective. Pose/resource/UV tests protect implementation contracts; they do not approve the art.


## Validation and review status

753 tests pass in 28 files; the production web build passes. Browser checks covered both treatments, front/three-quarter/side camera controls, painted walk and cast, and camera-facing artwork after orbit. The actual comparison supports the painted treatment as the closer current match. No full-roster conversion has been made; the choice between painted2.5D and fully volumetric characters remains to be settled with the user because the earlier request specifically asked for3D models.
