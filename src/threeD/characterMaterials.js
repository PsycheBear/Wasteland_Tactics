import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { BASE } from '../baseUrl.js';

export const CHARACTER_ATLAS_URL = `${BASE}/models/textures/shelter-material-atlas-v4.png`;
export const CHARACTER_ATLAS_LAYOUT = Object.freeze({
  columns: 4, rows: 2, width: 1774, height: 887, inset: 0.035,
});

// ImageGen's grayscale swatches, with measured neutral-gray medians. Dividing
// palette colors by this value keeps the atlas from muddying faction colors.
export const CHARACTER_ATLAS_SURFACES = Object.freeze(Object.fromEntries([
  ['fabric', 0, 0, 0.60000], ['leather', 1, 0, 0.55686], ['steel', 2, 0, 0.64706], ['rubber', 3, 0, 0.53333],
  ['fur', 0, 1, 0.63922], ['scales', 1, 1, 0.60392], ['synthetic', 2, 1, 0.67059], ['paintedmetal', 3, 1, 0.64706],
].map(([name, col, row, median]) => [name, Object.freeze({ col, row, median })])));

const ALIASES = Object.freeze({ cloth: 'fabric', clothing: 'fabric', hair: 'flat', metal: 'steel', armor: 'steel', 'painted-metal': 'paintedmetal', wood: 'leather' });
const sceneCaches = new WeakMap();
const CHARACTER_ATLAS = Object.freeze({ url: CHARACTER_ATLAS_URL, layout: CHARACTER_ATLAS_LAYOUT, surfaces: CHARACTER_ATLAS_SURFACES, aliases: ALIASES, prefix: 'shelter', emissive: 0.22, ambient: 0.5 });
const canonical = (surface, atlas = CHARACTER_ATLAS) => {
  const name = typeof surface === 'string' ? surface.toLowerCase() : 'flat';
  return Object.hasOwn(atlas.surfaces, name) ? name : atlas.aliases?.[name] || 'flat';
};

/** Source image rows run top to bottom; textures load with invertY=false. */
export function paletteAtlasRect(surface, atlas = CHARACTER_ATLAS) {
  const cell = atlas.surfaces[canonical(surface, atlas)];
  if (!cell) return null;
  const { columns, rows, inset } = atlas.layout;
  return Object.freeze({
    uOffset: (cell.col + inset) / columns,
    vOffset: (cell.row + inset) / rows,
    uScale: (1 - 2 * inset) / columns,
    vScale: (1 - 2 * inset) / rows,
    col: cell.col, row: cell.row,
  });
}
export const characterAtlasRect = surface => paletteAtlasRect(surface);

const defaultTextureFactory = (url, scene, options) => new Texture(url, scene, options);

function disposeCache(scene, cache) {
  if (cache.disposed) return;
  cache.disposed = true;
  for (const entry of cache.materials.values()) entry.material.dispose(false, false);
  for (const texture of cache.views.values()) texture.dispose();
  cache.baseTexture?.dispose();
  cache.materials.clear(); cache.views.clear(); cache.baseTexture = null;
  scene.onDisposeObservable.remove(cache.observer);
  const byAtlas = sceneCaches.get(scene);
  byAtlas?.delete(cache.atlas.url);
  if (!byAtlas?.size) sceneCaches.delete(scene);
}

function textureView(scene, cache, surface) {
  if (!cache.views.has(surface)) {
    // Babylon clones the Texture wrapper and references the same loaded GPU
    // image. Only the small UV transform differs; there is no new image upload.
    const texture = cache.baseTexture.clone();
    const rect = paletteAtlasRect(surface, cache.atlas);
    texture.name = `${cache.atlas.prefix}-atlas-${surface}`;
    texture.uOffset = rect.uOffset; texture.vOffset = rect.vOffset;
    texture.uScale = rect.uScale; texture.vScale = rect.vScale;
    texture.wrapU = Texture.CLAMP_ADDRESSMODE; texture.wrapV = Texture.CLAMP_ADDRESSMODE;
    texture.anisotropicFilteringLevel = 4;
    texture.gammaSpace = false;
    texture.hasAlpha = false;
    texture.metadata = { atlasUrl: cache.atlas.url, surface, ...rect };
    cache.views.set(surface, texture);
  }
  return cache.views.get(surface);
}

function applySurface(scene, cache, entry) {
  if (entry.surface === 'flat' || cache.failed || !cache.loaded || cache.disposed) return;
  entry.material.diffuseTexture = textureView(scene, cache, entry.surface);
  entry.material.diffuseColor = entry.color.scale(1 / cache.atlas.surfaces[entry.surface].median);
  entry.material.metadata.atlasApplied = true;
}

function ensureAtlas(scene, cache) {
  if (cache.baseTexture || cache.failed || cache.disposed) return;
  const ready = () => {
    if (cache.disposed || cache.failed) return;
    if (!cache.baseTexture) { cache.readyBeforeAssignment = true; return; }
    cache.loaded = true;
    for (const entry of cache.materials.values()) applySurface(scene, cache, entry);
  };
  const fail = () => {
    if (cache.disposed) return;
    cache.failed = true; cache.loaded = false;
    for (const entry of cache.materials.values()) {
      entry.material.diffuseTexture = null;
      entry.material.diffuseColor = entry.color.clone();
      entry.material.metadata.atlasApplied = false;
    }
  };
  try {
    cache.baseTexture = cache.textureFactory(cache.atlas.url, scene, {
      noMipmap: false, invertY: false, samplingMode: Texture.TRILINEAR_SAMPLINGMODE,
      gammaSpace: false, onLoad: ready, onError: fail,
    });
    cache.baseTexture.name = `${cache.atlas.prefix}-generated-material-atlas`;
    cache.baseTexture.hasAlpha = false;
    cache.baseTexture.gammaSpace = false;
    if (cache.readyBeforeAssignment || cache.baseTexture.isReady()) ready();
  } catch { fail(); }
}

/**
 * Shared illustrated materials for articulated mesh surfaces. Flat is deliberate:
 * eyes, lips, skin and small insignia should stay clean and readable. Non-flat
 * surfaces remain flat while the local atlas loads, and fall back cleanly if it fails.
 * textureFactory is an optional test seam; production uses Babylon's local Texture.
 */
export function acquireCharacterMaterials(scene, { textureFactory = defaultTextureFactory } = {}) {
  return acquirePaletteAtlasMaterials(scene, CHARACTER_ATLAS, { textureFactory });
}

/** The world and characters share the same palette/UV/lifecycle implementation, with separate image caches. */
export function acquirePaletteAtlasMaterials(scene, atlas, { textureFactory = defaultTextureFactory } = {}) {
  if (!scene || scene.isDisposed) throw new Error('Character materials require a live scene.');
  let byAtlas = sceneCaches.get(scene);
  if (!byAtlas) { byAtlas = new Map(); sceneCaches.set(scene, byAtlas); }
  let cache = byAtlas.get(atlas.url);
  if (!cache) {
    cache = { references: 0, materials: new Map(), views: new Map(), baseTexture: null,
      loaded: false, failed: false, disposed: false, readyBeforeAssignment: false, textureFactory, observer: null, atlas };
    byAtlas.set(atlas.url, cache);
    cache.observer = scene.onDisposeObservable.addOnce(() => disposeCache(scene, cache));
  }
  cache.references++;
  let released = false;
  return {
    material(color, surface = 'flat') {
      if (released || cache.disposed) throw new Error('These character materials have been released.');
      if (typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color)) throw new Error('Character palette colors must use six-digit hex values.');
      const hex = color.toLowerCase();
      const role = canonical(surface, atlas);
      const key = `${hex}:${role}`;
      if (!cache.materials.has(key)) {
        const material = new StandardMaterial(`${atlas.prefix}-${role}-${hex.slice(1)}`, scene);
        const base = Color3.FromHexString(hex);
        material.diffuseColor = base.clone();
        material.emissiveColor = base.scale(atlas.emissive ?? 0.22);
        material.ambientColor = base.scale(atlas.ambient ?? 0.5);
        material.specularColor = Color3.Black();
        material.specularPower = 1;
        material.backFaceCulling = true;
        material.metadata = { surface: role, paletteColor: hex, atlasUrl: role === 'flat' ? null : atlas.url, atlasApplied: false };
        cache.materials.set(key, { material, color: base, surface: role });
      }
      const entry = cache.materials.get(key);
      if (role !== 'flat') { ensureAtlas(scene, cache); applySurface(scene, cache, entry); }
      return entry.material;
    },
    release() {
      if (released) return;
      released = true;
      if (cache.disposed) return;
      cache.references--;
      if (cache.references === 0) disposeCache(scene, cache);
    },
  };
}
