# Local 3D character overrides

The game ships articulated characters built from Babylon meshes. Production GLB models can replace individual roster characters without changing the simulation, placement rules, or replay format. No external character service or remote model request is used by default.

The [second character art pass](art/README.md) uses an image-generated modeling sheet and a bundled surface atlas. Image generation supplies the reference and texture artwork; the articulated 3D geometry and deterministic poses remain runtime meshes. The generated textures live under `public/models/textures/` and preserve faction palettes through material tinting.

Place a model in `public/models/`, with any local textures beneath that same directory. Register overrides before creating the arena:

```js
import { registerModelAssets } from './src/threeD/modelAssets.js';

registerModelAssets({
  danse: {
    url: 'models/brotherhood/danse.glb',
    height: 2.1,
    scale: 1,
    forwardAxis: '+Z',
    animationMap: {
      idle: 'Idle',
      walk: 'Walk',
      attack: 'Rifle_Shot',
      cast: 'Ad_Victoriam',
      hit: 'Hit_Reaction',
      death: 'Death',
    },
    credit: 'Artist name — license / attribution',
  },
});
```

`registerModelAssets()` atomically replaces the registry. Keys must be real roster unit IDs. URLs may be `models/...glb` or the equivalent deployment-prefixed `/Wasteland_Tactics/models/...glb`. The resolver uses Vite's base URL, so the same manifest works with a different deployment base. Absolute external URLs, encoded or parent-relative paths, query strings, and fragments are rejected.

`height` is the target height in arena world units, before applying the additional `scale` multiplier. The default is 2.1. The importer centers the mesh horizontally, puts its feet at Y=0, and rotates its authored forward axis to +Z. Root position and facing remain owned by the arena.

Export one self-contained glTF 2.0 GLB with embedded PNG/JPEG/WebP textures, ordinary geometry, and in-place animation clips. Core metallic/roughness materials, `KHR_materials_unlit`, and `KHR_texture_transform` are supported. Only this loader and these material extensions are bundled. Draco, meshopt, and Basis Universal decoder extensions are disabled so models cannot trigger CDN JavaScript/WASM downloads. Optional external buffers and textures must also remain under the local models directory. Do not export cameras, lights, or root-motion locomotion as part of a character.

Animation mappings are optional and case-insensitive. Unmapped clips are matched against `idle`, `walk`, `attack`, `cast`, `hit`, and `death`. Missing action clips use idle, or the rest pose when no idle clip exists. Supply death and attack clips for complete combat feedback. Keep skin weights, bones, morph targets, mesh nodes, and animations in the same GLB.

## Arena integration

```js
const imported = await createModelCharacter(scene, {
  unitId: 'danse', uid: 'blue-danse', stars: 2, side: 'blue',
});
```

`createModelCharacter()` returns `null` when an override is absent, invalid, missing, or fails to load. The scene retains its immediately available bundled character. If an actor is removed while loading, dispose the late imported result instead of installing it.

Both imported and bundled characters expose:

```js
{
  root, meshes,
  animate({ time, action, speed, alive, attackProgress, castRemaining }),
  setSelected(boolean),
  dispose(),
}
```

`animate()` seeks paused clips directly. Identical inputs produce the same pose even after seeking backward. Movement uses replay time; attack and casting progress can be supplied explicitly. A dead actor seeks the end of its death clip unless `deathProgress` is provided. The adapter never starts a wall-clock animation loop.

Each scene caches one source container per URL. Characters get independent transforms, skeletons, morph targets, and animation groups. Materials stay shared and are not changed by selection. Disposing one character disposes only its instance; scene disposal clears the cache and its sources. Failed URLs are cached until a new scene is created, preventing repeated requests for a missing file.

## Desktop runtime

The Tauri window uses its WebView's WebGL implementation. The existing self-only script and connection policy permits bundled Babylon modules, deployment-local model files, and Vite's bundled module workers. Embedded textures use the existing `blob:`/`data:` image allowances. This adapter does not require remote scripts, a WASM decoder, or a new native capability. Actual graphics availability still depends on the installed WebView and graphics driver; arena code should preserve its WebGL failure fallback.

References: [Babylon file loading](https://doc.babylonjs.com/features/featuresDeepDive/importers/loadingFileTypes/), [AssetContainer cloning implementation](https://github.com/BabylonJS/Babylon.js/blob/9.37.1/packages/dev/core/src/assetContainer.ts), and [Tauri CSP documentation](https://v2.tauri.app/security/csp/).
