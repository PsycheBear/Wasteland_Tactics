import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader.js';
import { BASE } from '../baseUrl.js';
import { UNIT_DATABASE } from '../data/units.js';

export const MODEL_ROOT = `${BASE}/models/`;
export const MODEL_ANIMATIONS = Object.freeze(['idle', 'walk', 'attack', 'cast', 'hit', 'death']);

// Opt-in overrides only. The bundled articulated models remain the default.
// Add local files under public/models/, then register the matching roster keys.
export const MODEL_ASSETS = Object.create(null);
const caches = new WeakMap();
let loadersReady;
let nextInstance = 0;
const own = (object, key) => Object.hasOwn(object, key);
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;

/** Resolve only deployment-local model URLs. Schemes, encoded paths, traversal and queries are rejected. */
export function resolveLocalModelUrl(value) {
  if (typeof value !== 'string' || !value.trim()) throw new Error('A model needs a local GLB URL.');
  let path = value.trim();
  if (path.startsWith('./')) path = path.slice(2);
  if (path.startsWith('models/')) path = `${BASE}/${path}`;
  if (!path.startsWith(MODEL_ROOT) || !/^[A-Za-z0-9_./-]+$/.test(path) || path.includes('//')
    || path.split('/').some(segment => segment === '.' || segment === '..') || !/\.glb$/i.test(path)) {
    throw new Error(`Model files must be local GLBs under ${MODEL_ROOT}.`);
  }
  return path;
}

export function validateModelAsset(entry) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) throw new Error('A model manifest entry must be an object.');
  const scale = entry.scale ?? 1;
  const height = entry.height ?? 2.1;
  if (!Number.isFinite(scale) || scale <= 0 || scale > 1000 || !Number.isFinite(height) || height < 0.1 || height > 20) throw new Error('Model scale and height must be finite positive values.');
  const forwardAxis = entry.forwardAxis ?? '+Z';
  if (!['+Z', '-Z', '+X', '-X'].includes(forwardAxis)) throw new Error('Model forwardAxis must be +Z, -Z, +X or -X.');
  const animationMap = entry.animationMap ?? {};
  if (!animationMap || typeof animationMap !== 'object' || Array.isArray(animationMap)
    || Object.entries(animationMap).some(([key, name]) => !MODEL_ANIMATIONS.includes(key) || typeof name !== 'string' || !name.trim() || name.length > 120)) {
    throw new Error('Animation mappings must name idle, walk, attack, cast, hit or death clips.');
  }
  if (entry.credit !== undefined && (typeof entry.credit !== 'string' || entry.credit.length > 2000)) throw new Error('Model credit must be plain text.');
  return Object.freeze({ url: resolveLocalModelUrl(entry.url), scale, height, forwardAxis,
    animationMap: Object.freeze(Object.fromEntries(Object.entries(animationMap).map(([key, name]) => [key, name.trim()]))), credit: entry.credit || '' });
}

/** Replace the opt-in manifest atomically; invalid entries leave the previous registry intact. */
export function registerModelAssets(manifest = {}) {
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) throw new Error('The model manifest must be keyed by roster unit ID.');
  const next = Object.fromEntries(Object.entries(manifest).map(([unitId, entry]) => {
    if (!own(UNIT_DATABASE, unitId)) throw new Error(`Unknown model roster unit: ${unitId}.`);
    return [unitId, validateModelAsset(entry)];
  }));
  for (const unitId of Object.keys(MODEL_ASSETS)) delete MODEL_ASSETS[unitId];
  Object.assign(MODEL_ASSETS, next);
  return { ...MODEL_ASSETS };
}

export const hasModelAsset = unitId => own(MODEL_ASSETS, unitId);

/** Also constrain textures/buffers referenced inside an otherwise-local GLB. */
export function resolveLocalModelResource(value) {
  if (typeof value !== 'string') throw new Error('Invalid model resource URL.');
  if (/^data:(?:image\/(?:png|jpeg|webp)|application\/octet-stream);base64,[A-Za-z0-9+/=\s]+$/i.test(value)) return value;
  let path = value;
  if (/^[A-Za-z][A-Za-z0-9+.-]*:/.test(path)) {
    const current = typeof window !== 'undefined' ? new URL(window.location.href) : null;
    const resource = new URL(path);
    if (!current || resource.protocol !== current.protocol || resource.host !== current.host || resource.search || resource.hash) throw new Error('Remote model resources are disabled.');
    path = resource.pathname;
  }
  if (!path.startsWith(MODEL_ROOT) || !/^[A-Za-z0-9_./-]+$/.test(path) || path.includes('//')
    || path.split('/').some(segment => segment === '.' || segment === '..')) throw new Error('Model resources must stay inside the local models directory.');
  return path;
}

function cacheFor(scene) {
  let cache = caches.get(scene);
  if (cache) return cache;
  cache = { disposed: false, entries: new Map() };
  caches.set(scene, cache);
  scene.onDisposeObservable.addOnce(() => {
    cache.disposed = true;
    for (const record of cache.entries.values()) record.container?.dispose();
    cache.entries.clear();
    caches.delete(scene);
  });
  return cache;
}

async function loadSource(scene, url) {
  const cache = cacheFor(scene);
  if (cache.disposed || scene.isDisposed) return null;
  if (!cache.entries.has(url)) {
    const record = { container: null, promise: null };
    cache.entries.set(url, record);
    record.promise = (async () => {
      // Register only glTF 2.0 plus the two small material extensions used by local character art.
      // Importing the all-format registry would also bundle FBX, USD and splat loaders.
      loadersReady ||= Promise.all([
        import('@babylonjs/loaders/glTF/2.0/glTFLoader.js'),
        import('@babylonjs/loaders/glTF/2.0/Extensions/KHR_materials_unlit.js'),
        import('@babylonjs/loaders/glTF/2.0/Extensions/KHR_texture_transform.js'),
      ]);
      await loadersReady;
      if (cache.disposed || scene.isDisposed) return null;
      const container = await LoadAssetContainerAsync(url, scene, { pluginExtension: '.glb', pluginOptions: { gltf: {
        animationStartMode: 0,
        preprocessUrlAsync: async resource => resolveLocalModelResource(resource),
        // Decoder extensions can fetch remote JS/WASM. Ship ordinary GLBs with embedded PNG/JPEG instead.
        extensionOptions: { KHR_draco_mesh_compression: { enabled: false }, EXT_meshopt_compression: { enabled: false }, KHR_texture_basisu: { enabled: false } },
      } } });
      if (cache.disposed || scene.isDisposed) { container.dispose(); return null; }
      record.container = container;
      return container;
    })().catch(() => null); // Cache failures too: repeated actors must not retry a missing asset every frame.
  }
  return cache.entries.get(url).promise;
}

/** Names are matched before per-instance prefixes are added to cloned animation groups. */
export function mapModelAnimations(groups, animationMap = {}, sourceNames = groups.map(group => group.name)) {
  const byName = new Map(sourceNames.map((name, index) => [String(name).toLowerCase(), groups[index]]));
  return Object.fromEntries(MODEL_ANIMATIONS.map(action => [action, byName.get((animationMap[action] || action).toLowerCase()) || null]));
}

const actionClip = action => ({ ready: 'idle', move: 'walk', windup: 'attack', attack: 'attack', casting: 'cast', ability: 'cast', stunned: 'hit', dodge: 'hit', death: 'death', revive: 'idle', victory: 'idle' }[action] || (MODEL_ANIMATIONS.includes(action) ? action : 'idle'));

/** Derive a clip frame solely from the requested replay state; seeking backward never depends on wall time. */
export function modelAnimationFrame(group, clip, input = {}) {
  const start = finite(group.from);
  const end = Math.max(start, finite(group.to, start));
  const length = end - start;
  if (!length) return start;
  const fps = Math.max(1, finite(group.targetedAnimations?.[0]?.animation?.framePerSecond, 30));
  if (clip === 'death' && input.alive === false) return start + length * clamp(finite(input.deathProgress, 1), 0, 1);
  if (clip === 'attack' && Number.isFinite(input.attackProgress)) return start + length * clamp(input.attackProgress, 0, 1);
  if (clip === 'cast' && Number.isFinite(input.castRemaining)) return start + length * clamp(1 - input.castRemaining / (length / fps), 0, 1);
  const time = Math.max(0, finite(input.time));
  const speed = Math.max(0, finite(input.speed, 1));
  return start + ((time * fps * speed) % length);
}

/**
 * Optional production-model adapter. Returns null for absent, invalid or failed overrides so
 * the scene can keep its immediately available articulated character. Feet are at Y=0,
 * forward is +Z, and root position/rotation are always owned by the scene coordinator.
 */
export async function createModelCharacter(scene, options = {}, legacyOptions = {}) {
  if (typeof options === 'string') options = { ...legacyOptions, unitId: options };
  const { unitId, side = 'blue', stars = 1 } = options;
  const raw = options.manifest ? options.manifest[unitId] : MODEL_ASSETS[unitId];
  if (!raw || !scene || scene.isDisposed) return null;
  let entries;
  let root;
  let selectionMaterial;
  try {
    const asset = validateModelAsset(raw);
    const container = await loadSource(scene, asset.url);
    if (!container || scene.isDisposed) return null;
    const uid = options.uid || `model-${unitId}-${++nextInstance}`;
    // Mesh transforms, morph targets, skeletons and animation groups are independent per actor.
    // Materials stay cached/shared and are never mutated by selection or instance disposal.
    entries = container.instantiateModelsToScene(name => `${uid}:${name}`, false, { doNotInstantiate: true });
    root = new TransformNode(`${uid}:root`, scene);
    const visual = new TransformNode(`${uid}:visual`, scene);
    visual.parent = root;
    visual.rotation.y = ({ '+Z': 0, '-Z': Math.PI, '+X': -Math.PI / 2, '-X': Math.PI / 2 })[asset.forwardAxis];
    for (const node of entries.rootNodes) { node.parent = visual; node.setEnabled?.(true); }
    const bodyMeshes = root.getChildMeshes(false).filter(mesh => mesh.getTotalVertices() > 0);
    if (!bodyMeshes.length) throw new Error('This GLB contains no renderable character meshes.');
    for (const mesh of bodyMeshes) mesh.computeWorldMatrix(true);
    const bounds = visual.getHierarchyBoundingVectors(true);
    const height = bounds.max.y - bounds.min.y;
    if (!Number.isFinite(height) || height <= 0.000001) throw new Error('This GLB has invalid character bounds.');
    const scale = asset.height / height * asset.scale;
    visual.scaling.setAll(scale);
    visual.position.set(-(bounds.min.x + bounds.max.x) / 2 * scale, -bounds.min.y * scale, -(bounds.min.z + bounds.max.z) / 2 * scale);
    root.metadata = { unitId, uid, side, stars, modelSource: 'glb', credit: asset.credit, selected: false };
    for (const mesh of bodyMeshes) mesh.metadata = { ...mesh.metadata, unitId, uid, side };
    const ring = CreateTorus(`${uid}:selection`, { diameter: clamp((bounds.max.x - bounds.min.x) * scale * 1.2, 0.8, 3), thickness: 0.04, tessellation: 24 }, scene);
    ring.parent = root; ring.position.y = 0.035; ring.isPickable = false;
    selectionMaterial = new StandardMaterial(`${uid}:selection-material`, scene);
    selectionMaterial.diffuseColor = Color3.FromHexString(side === 'red' ? '#e69a83' : '#78d5e3');
    selectionMaterial.emissiveColor = selectionMaterial.diffuseColor.scale(0.7);
    ring.material = selectionMaterial; ring.setEnabled(false);
    const groups = entries.animationGroups;
    const animations = mapModelAnimations(groups, asset.animationMap, container.animationGroups.map(group => group.name));
    for (const group of groups) { group.start(false, 1, group.from, group.to); group.pause(); }
    let disposed = false;
    const character = {
      root, meshes: bodyMeshes, skeletons: entries.skeletons, animationGroups: groups, source: 'glb',
      animate(input = {}) {
        if (disposed || scene.isDisposed) return;
        const clip = input.alive === false ? 'death' : actionClip(input.action || 'idle');
        const active = animations[clip] || animations.idle;
        // Reset every clip channel before seeking the chosen clip, including on backward seeks.
        for (const group of groups) group.goToFrame(group.from);
        if (active) active.goToFrame(modelAnimationFrame(active, active === animations[clip] ? clip : 'idle', input));
      },
      setSelected(value) { if (!disposed) { ring.setEnabled(!!value); root.metadata.selected = !!value; } },
      dispose() {
        if (disposed) return;
        disposed = true;
        entries.dispose();
        root.dispose(false, false);
        selectionMaterial.dispose();
      },
    };
    character.animate({ time: 0, action: 'idle', alive: true });
    return character;
  } catch (error) {
    entries?.dispose(); root?.dispose(false, false); selectionMaterial?.dispose();
    options.onError?.(error);
    return null;
  }
}
