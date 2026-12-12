import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { Geometry } from '@babylonjs/core/Meshes/geometry.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { Material } from '@babylonjs/core/Materials/material.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { BASE } from '../baseUrl.js';
import { cutoutMotionPose, cutoutMotionSeed, cutoutSilhouetteHull, transformedCutoutBounds } from './illustratedMotion.js';

// Shared 2.5D character geometry. World movement and yaw remain owned by the scene.
const caches = new WeakMap();
const preparedAssets = new WeakMap();
const sceneGeometries = new WeakMap();
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
const pointKey = point => `${point[0]},${point[1]}`;
const signedArea = ring => ring.reduce((sum, point, index) => {
  const next = ring[(index + 1) % ring.length]; return sum + point[0] * next[1] - next[0] * point[1];
}, 0) / 2;

function simplifyGridRing(ring) {
  return ring.filter((point, index) => {
    const previous = ring[(index + ring.length - 1) % ring.length], next = ring[(index + 1) % ring.length];
    return (point[0] - previous[0]) * (next[1] - point[1]) !== (point[1] - previous[1]) * (next[0] - point[0]);
  });
}

/** Build-time utility: trace RGBA alpha into global image-pixel boundary rings, including holes. */
export function traceAlphaContours(rgba, width, height, { rect = [0, 0, width, height], threshold = 32 } = {}) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width * height > 16777216
    || !rgba || rgba.length !== width * height * 4) throw new Error('Alpha tracing requires bounded image dimensions and RGBA bytes.');
  if (!Array.isArray(rect) || rect.length !== 4 || rect.some(value => !Number.isInteger(value))) throw new Error('Trace rectangles use integer image pixels.');
  const [left, top, w, h] = rect;
  if (left < 0 || top < 0 || w < 1 || h < 1 || left + w > width || top + h > height) throw new Error('Trace rectangle is outside the image.');
  const cutoff = clamp(finite(threshold, 32), 1, 255);
  const opaque = (x, y) => x >= left && y >= top && x < left + w && y < top + h && rgba[(y * width + x) * 4 + 3] >= cutoff;
  const edges = [];
  const add = (a, b) => edges.push({ a, b, used: false });
  for (let y = top; y < top + h; y++) for (let x = left; x < left + w; x++) {
    if (!opaque(x, y)) continue;
    if (!opaque(x, y - 1)) add([x, y], [x + 1, y]);
    if (!opaque(x + 1, y)) add([x + 1, y], [x + 1, y + 1]);
    if (!opaque(x, y + 1)) add([x + 1, y + 1], [x, y + 1]);
    if (!opaque(x - 1, y)) add([x, y + 1], [x, y]);
  }
  const outgoing = new Map();
  for (const edge of edges) {
    const key = pointKey(edge.a); if (!outgoing.has(key)) outgoing.set(key, []); outgoing.get(key).push(edge);
  }
  const contours = [];
  for (const first of edges) {
    if (first.used) continue;
    const ring = []; let edge = first;
    while (edge && !edge.used) {
      edge.used = true; ring.push(edge.a);
      if (pointKey(edge.b) === pointKey(first.a)) break;
      const dx = edge.b[0] - edge.a[0], dy = edge.b[1] - edge.a[1];
      const candidates = (outgoing.get(pointKey(edge.b)) || []).filter(candidate => !candidate.used);
      // At a diagonal pixel contact, turn right around the current island rather than bridge its transparent corner.
      candidates.sort((a, b) => {
        const turn = candidate => Math.atan2(dx * (candidate.b[1] - candidate.a[1]) - dy * (candidate.b[0] - candidate.a[0]), dx * (candidate.b[0] - candidate.a[0]) + dy * (candidate.b[1] - candidate.a[1]));
        return turn(b) - turn(a);
      });
      edge = candidates[0];
    }
    const simplified = simplifyGridRing(ring);
    if (simplified.length >= 3 && Math.abs(signedArea(simplified)) > 0) contours.push(simplified);
  }
  return contours;
}

function normalizedContours(input, width, height) {
  const contours = typeof input?.[0]?.[0] === 'number' ? [input] : input;
  if (!Array.isArray(contours) || !contours.length) throw new Error('Each cutout part needs alpha-traced contour rings.');
  return contours.map(ring => {
    if (!Array.isArray(ring) || ring.length < 3 || ring.length > 20000) throw new Error('Cutout contours need 3–20000 points.');
    const copy = ring.map(point => {
      if (!Array.isArray(point) || point.length !== 2 || point.some(value => !Number.isFinite(value))
        || point[0] < 0 || point[1] < 0 || point[0] > width || point[1] > height) throw new Error('Contour points must stay inside the source image.');
      return [point[0], point[1]];
    });
    if (pointKey(copy[0]) === pointKey(copy.at(-1))) copy.pop();
    if (copy.length < 3 || Math.abs(signedArea(copy)) < .001) throw new Error('Cutout contours must enclose an area.');
    return copy;
  });
}

/** Exact trapezoid bands preserve contour holes without per-pixel quads or a triangulation dependency. */
function contourBands(contours) {
  const ys = [...new Set(contours.flatMap(ring => ring.map(point => point[1])))].sort((a, b) => a - b);
  const pointCount = contours.reduce((sum, ring) => sum + ring.length, 0);
  if (pointCount * ys.length > 20000000) throw new Error('Simplify cutout contours before building a review asset.');
  const bands = [];
  for (let line = 0; line + 1 < ys.length; line++) {
    const top = ys[line], bottom = ys[line + 1], lineY = (top + bottom) / 2;
    const crossings = [];
    for (const ring of contours) for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      if ((a[1] <= lineY && b[1] > lineY) || (b[1] <= lineY && a[1] > lineY)) {
        const xAt = y => a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0]);
        crossings.push({ middle: xAt(lineY), top: xAt(top), bottom: xAt(bottom) });
      }
    }
    crossings.sort((a, b) => a.middle - b.middle);
    for (let i = 0; i + 1 < crossings.length; i += 2) {
      const left = crossings[i], right = crossings[i + 1]; if (right.middle - left.middle < .0001) continue;
      const points = [[left.top, top], [right.top, top], [right.bottom, bottom], [left.bottom, bottom]];
      bands.push(points.filter((point, index) => pointKey(point) !== pointKey(points[(index + points.length - 1) % points.length])));
    }
    if (bands.length > 100000) throw new Error('Cutout contour complexity exceeds the review-asset budget.');
  }
  return bands;
}

/** Real front/back/edge mesh geometry, with image-global UVs and a +Z painted front. */
export function buildCutoutVertexData({ contours, width, height, pivot, scale = 1, depth = .04 }) {
  const rings = normalizedContours(contours, width, height);
  if (!Array.isArray(pivot) || pivot.length !== 2 || pivot.some(value => !Number.isFinite(value)) || !Number.isFinite(scale) || scale <= 0
    || !Number.isFinite(depth) || depth < .001 || depth > .2) throw new Error('Cutout geometry requires a finite pivot, scale and shallow depth.');
  const positions = [], normals = [], uvs = [], indices = [];
  const vertex = ([x, y], z) => { positions.push((pivot[0] - x) * scale, (pivot[1] - y) * scale, z); uvs.push(x / width, y / height); };
  const face = (points, z, reverse = false) => {
    const first = positions.length / 3; points.forEach(point => vertex(point, z));
    for (let i = 1; i + 1 < points.length; i++) {
      if (reverse) indices.push(first, first + i + 1, first + i);
      else indices.push(first, first + i, first + i + 1);
    }
  };
  for (const points of contourBands(rings)) {
    face(points, depth / 2, true); face(points, -depth / 2);
  }
  for (const ring of rings) for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length], first = positions.length / 3;
    vertex(a, -depth / 2); vertex(b, -depth / 2); vertex(b, depth / 2); vertex(a, depth / 2);
    indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  if (!positions.length || positions.length / 3 > 500000) throw new Error('Cutout part geometry is empty or too complex.');
  VertexData.ComputeNormals(positions, indices, normals);
  const data = new VertexData(); Object.assign(data, { positions, normals, uvs, indices }); return data;
}

export function validateCutoutAsset(asset) {
  if (!asset || typeof asset !== 'object') throw new Error('A cutout requires a sidecar asset manifest.');
  const { width, height } = asset;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > 4096 || height > 4096) throw new Error('Cutout source dimensions must be 1–4096 pixels.');
  if (typeof asset.url !== 'string' || !asset.url.startsWith(`${BASE}/`) || !/^[A-Za-z0-9_./-]+\.(png|webp)$/i.test(asset.url)
    || asset.url.includes('//') || asset.url.split('/').some(part => part === '..' || part === '.')) throw new Error('Cutout art must be a deployment-local PNG or WebP.');
  const bounds = asset.bounds || [0, 0, width, height];
  if (!Array.isArray(bounds) || bounds.length !== 4 || bounds.some(value => !Number.isFinite(value)) || bounds[0] < 0 || bounds[1] < 0
    || bounds[2] <= 0 || bounds[3] <= 0 || bounds[0] + bounds[2] > width || bounds[1] + bounds[3] > height) throw new Error('Cutout bounds must stay inside the source image.');
  const origin = asset.origin || [bounds[0] + bounds[2] / 2, bounds[1] + bounds[3]];
  const worldHeight = asset.worldHeight ?? 2.2;
  const motionScale = asset.motionScale ?? 1;
  if (!Number.isFinite(motionScale) || motionScale < .1 || motionScale > 1) throw new Error('Cutout motionScale must be between 0.1 and 1.');
  const motionStyle = asset.motionStyle ?? 'articulated';
  if (!['articulated', 'painted-body'].includes(motionStyle)) throw new Error('Cutout motionStyle must be articulated or painted-body.');
  if (!Number.isFinite(worldHeight) || worldHeight < .3 || worldHeight > 8 || !Array.isArray(origin) || origin.length !== 2 || origin.some(value => !Number.isFinite(value))) throw new Error('Cutout scale and origin are invalid.');
  if (!Array.isArray(asset.parts) || !asset.parts.length || asset.parts.length > 32) throw new Error('Cutouts need 1–32 articulated parts.');
  const names = new Set();
  const parts = asset.parts.map(part => {
    if (!part || typeof part.name !== 'string' || !/^[A-Za-z0-9_-]{1,80}$/.test(part.name) || names.has(part.name)) throw new Error('Cutout part names must be unique.');
    names.add(part.name);
    if (!Array.isArray(part.pivot) || part.pivot.length !== 2 || part.pivot.some(value => !Number.isFinite(value))) throw new Error('Every cutout part needs a global pixel pivot.');
    const depth = part.depth ?? .04, z = part.z ?? 0;
    if (!Number.isFinite(depth) || depth < .001 || depth > .2 || !Number.isFinite(z) || Math.abs(z) > 2) throw new Error('Cutout depth or layer is invalid.');
    return { ...part, pivot: [...part.pivot], contours: normalizedContours(part.contours, width, height), depth, z };
  });
  const byName = new Map(parts.map(part => [part.name, part]));
  for (const part of parts) {
    const visited = new Set([part.name]); let parent = part.parent;
    while (parent) {
      if (!byName.has(parent) || visited.has(parent)) throw new Error('Cutout parents must form a valid acyclic hierarchy.');
      visited.add(parent); parent = byName.get(parent).parent;
    }
  }
  return { ...asset, width, height, bounds: [...bounds], origin: [...origin], worldHeight, motionScale, motionStyle, parts };
}

function acquireMaterial(scene, url, textureFactory) {
  let byUrl = caches.get(scene);
  if (!byUrl) { byUrl = new Map(); caches.set(scene, byUrl); }
  let entry = byUrl.get(url);
  if (!entry) {
    const material = new StandardMaterial('illustrated-cutout-art', scene);
    // The diffuse texture provides both color and alpha. White emissive illumination
    // preserves its painted RGB exactly; using the same emissive texture would square RGB.
    material.diffuseColor = Color3.Black(); material.emissiveColor = Color3.White(); material.ambientColor = Color3.Black();
    material.specularColor = Color3.Black(); material.disableLighting = true; material.backFaceCulling = false;
    material.useAlphaFromDiffuseTexture = true; material.transparencyMode = Material.MATERIAL_ALPHATEST; material.alphaCutOff = .12;
    material.metadata = { kind: 'illustrated-cutout', url, loaded: false };
    const texture = textureFactory(url, scene, { noMipmap: false, invertY: false, samplingMode: Texture.TRILINEAR_SAMPLINGMODE,
      onLoad: () => { if (material.metadata) material.metadata.loaded = true; },
      onError: (_message, error) => { if (material.metadata) { material.metadata.loadError = true; material.metadata.errorMessage = `Painted character texture failed: ${url}`; material.metadata.cause = error?.message || ''; } } });
    texture.hasAlpha = true; texture.wrapU = Texture.CLAMP_ADDRESSMODE; texture.wrapV = Texture.CLAMP_ADDRESSMODE;
    texture.gammaSpace = true; texture.anisotropicFilteringLevel = 4;
    material.diffuseTexture = texture; material.emissiveTexture = null;
    entry = { material, texture, references: 0, disposed: false };
    entry.dispose = () => {
      if (entry.disposed) return; entry.disposed = true;
      material.dispose(false, false); texture.dispose(); byUrl.delete(url);
      scene.onDisposeObservable.remove(entry.observer); if (!byUrl.size) caches.delete(scene);
    };
    entry.observer = scene.onDisposeObservable.addOnce(entry.dispose); byUrl.set(url, entry);
  }
  entry.references++; let released = false;
  return { material: entry.material, release() { if (released) return; released = true; if (--entry.references <= 0) entry.dispose(); } };
}

const roleAliases = {
  body: 'torso', coat: 'torso', leftarm: 'armLeft', leftupperarm: 'armLeft', upperarml: 'armLeft', rightarm: 'armRight', rightupperarm: 'armRight', upperarmr: 'armRight',
  leftforearm: 'forearmLeft', forearml: 'forearmLeft', rightforearm: 'forearmRight', forearmr: 'forearmRight',
  lefthand: 'handLeft', righthand: 'handRight',
  leftleg: 'legLeft', thighl: 'legLeft', rightleg: 'legRight', thighr: 'legRight', leftshin: 'shinLeft', leftboot: 'shinLeft', shinl: 'shinLeft', rightshin: 'shinRight', rightboot: 'shinRight', shinr: 'shinRight',
};
const roleName = value => roleAliases[String(value).toLowerCase().replace(/[-_]/g, '')] || value;
const defaultTextureFactory = (url, scene, options) => new Texture(url, scene, options);

function prepareAsset(asset) {
  let prepared = preparedAssets.get(asset);
  if (!prepared) {
    const source = validateCutoutAsset(asset), pixelScale = source.worldHeight / source.bounds[3];
    const parts = source.parts.map(part => ({ part, data: buildCutoutVertexData({ ...part, width: source.width, height: source.height, scale: pixelScale }) }));
    prepared = { source, pixelScale, parts, silhouette: cutoutSilhouetteHull(source, pixelScale) }; preparedAssets.set(asset, prepared);
  }
  return prepared;
}

function geometriesFor(scene, prepared) {
  let cache = sceneGeometries.get(scene);
  if (!cache) {
    cache = new Map(); sceneGeometries.set(scene, cache);
    scene.onDisposeObservable.addOnce(() => {
      for (const geometries of cache.values()) for (const geometry of geometries) if (!geometry.isDisposed()) geometry.dispose();
      cache.clear(); sceneGeometries.delete(scene);
    });
  }
  let geometries = cache.get(prepared);
  // Babylon disposes a Geometry after its final mesh releases it. CPU vertex data
  // stays cached so a later shop purchase can recreate GPU buffers without retracing.
  if (!geometries || geometries.some(geometry => geometry.isDisposed())) {
    geometries = prepared.parts.map(({ part, data }) => new Geometry(`painted:${prepared.source.url}:${part.name}`, scene, data));
    cache.set(prepared, geometries);
  }
  return geometries;
}

/** Synchronous when contours are present; Babylon loads only the shared local texture asynchronously. */
export function createIllustratedCutout(scene, { asset, unitId = 'piper', uid = 'piper-cutout', side = 'blue', stars = 1, cameraFacing = false, textureFactory = defaultTextureFactory } = {}) {
  if (!scene || scene.isDisposed) throw new Error('Cutouts require a live scene.');
  // Manifests are immutable art assets: validation and CPU tessellation happen once.
  const preparedAsset = prepareAsset(asset), { source, pixelScale, parts: prepared } = preparedAsset;
  const geometries = geometriesFor(scene, preparedAsset);
  const shared = acquireMaterial(scene, source.url, textureFactory);
  const root = new TransformNode(`${uid}:root`, scene), visual = new TransformNode(`${uid}:illustration`, scene);
  const poseRoot = new TransformNode(`${uid}:painted-pose`, scene);
  visual.parent = root; visual.billboardMode = cameraFacing ? TransformNode.BILLBOARDMODE_Y : TransformNode.BILLBOARDMODE_NONE;
  poseRoot.parent = visual;
  root.metadata = { unitId, uid, side, stars, artStyle: 'articulated 2.5D illustration', source: 'illustrated-cutout', motionStyle: source.motionStyle, cameraFacing: !!cameraFacing, selected: false };
  root.scaling.setAll(1 + (clamp(finite(Number(stars), 1), 1, 3) - 1) * .035);
  const parts = Object.create(null), bases = new Map(), meshes = [], rig = { kind: 'illustrated-cutout', parts, visual, pose: poseRoot };
  for (const { part } of prepared) parts[part.name] = new TransformNode(`${uid}:${part.name}`, scene);
  for (const [index, { part }] of prepared.entries()) {
    const node = parts[part.name], parentPart = source.parts.find(candidate => candidate.name === part.parent);
    const parentPivot = parentPart?.pivot || source.origin;
    node.parent = parentPart ? parts[parentPart.name] : poseRoot;
    node.position.set((parentPivot[0] - part.pivot[0]) * pixelScale, (parentPivot[1] - part.pivot[1]) * pixelScale, part.z - (parentPart?.z || 0));
    bases.set(node, node.position.clone()); rig[roleName(part.role || part.name)] = node;
    const mesh = new Mesh(`${uid}:${part.name}:painted-mesh`, scene); geometries[index].applyToMesh(mesh);
    mesh.parent = node; mesh.material = shared.material; mesh.isPickable = true; mesh.renderOutline = false; mesh.receiveShadows = false;
    mesh.metadata = { kind: 'illustrated-cutout-part', unitId, uid, part: part.name, alphaTraced: true, depth: part.depth };
    meshes.push(mesh);
  }
  let disposed = false;
  const paintedBody = source.motionStyle === 'painted-body';
  const motionSeed = cutoutMotionSeed(uid);
  let muzzleAnchor = null;
  const partByNode = new Map(source.parts.map(part => [parts[part.name], part]));
  const weaponArms = ['Right', 'Left'].map(hand => {
    const node = rig[`arm${hand}`], part = partByNode.get(node);
    if (!part) return null;
    const descendants = source.parts.filter(candidate => {
      let current = candidate;
      while (current) { if (current.name === part.name) return true; current = source.parts.find(parent => parent.name === current.parent); }
      return false;
    });
    let reach = -1, tip = null;
    for (const candidate of descendants) for (const ring of candidate.contours) for (const point of ring) {
      const distance = Math.hypot(point[0] - part.pivot[0], point[1] - part.pivot[1]);
      if (distance > reach) { reach = distance; tip = { node: parts[candidate.name], part: candidate, point }; }
    }
    const restAngle = tip ? Math.atan2(tip.point[1] - part.pivot[1], tip.point[0] - part.pivot[0]) : 0;
    return { hand, node, part, reach, tip, restAngle };
  }).filter(Boolean).sort((a, b) => b.reach - a.reach);
  let activeWeaponArm = weaponArms[0] || null;
  const chooseWeaponArm = input => {
    const hand = String(input.weaponHand || '').toLowerCase();
    if (hand === 'left' || hand === 'right') return weaponArms.find(candidate => candidate.hand.toLowerCase() === hand) || weaponArms[0];
    if (/medical|microphone|radiation/.test(String(input.weaponKind || ''))) return weaponArms.find(candidate => candidate.hand === 'Right') || weaponArms[0];
    return weaponArms[0];
  };
  // The painted body shares an outline between adjacent slices. Keep pivots
  // overlapping on steps and reserve full extension for the leading shoulder.
  const rotate = (name, angle, combatArms, input, motion) => {
    const node = rig[name];
    if (!node) return;
    const arm = /^(arm|forearm|hand)(Left|Right)$/.test(name);
    if (!paintedBody || ['head', 'torso', 'weapon'].includes(name)) {
      node.rotation.z = angle * source.motionScale;
    } else if (arm && combatArms) {
      if (!name.endsWith(activeWeaponArm?.hand || 'Right')) return;
      const raising = input.jointMotion && motion.attackMode === 'ranged' && name.startsWith('arm');
      node.rotation.z = angle * (raising ? clamp((activeWeaponArm.restAngle + (input.aimPitch || 0)) / 1.1, .64, 1.72) : 1);
    } else if (input.jointMotion && !combatArms) {
      if (arm) {
        const cheer = input.action === 'victory';
        node.rotation.z = clamp(angle * .72, cheer ? -1.38 : -.45, cheer ? 1.38 : .45);
        node.position.y += Math.abs(node.rotation.z) * .024;
      } else if (name.startsWith('leg')) {
        node.rotation.z = angle * .65;
        node.position.y += Math.max(0, angle) * .23;
      } else if (name === 'tail') node.rotation.z = angle * .74;
    }
  };
  const animate = (input = {}) => {
    if (disposed) return;
    for (const [node, base] of bases) { node.position.copyFrom(base); node.rotation.set(0, 0, 0); }
    // Babylon billboards expect a -Z-facing plane; the adapter's painted front is +Z.
    visual.position.set(0, 0, 0); visual.rotation.set(0, cameraFacing ? Math.PI : 0, 0);
    const motion = cutoutMotionPose(input, { unitId, seed: motionSeed, paintedBody });
    activeWeaponArm = chooseWeaponArm(input) || null;
    const combatArms = ['attack', 'windup'].includes(input.action);
    for (const [name, angle] of Object.entries(motion.joints)) {
      const mapped = activeWeaponArm?.hand === 'Left' && /^(arm|forearm|hand)(Left|Right)$/.test(name)
        ? name.replace(/(Left|Right)$/, suffix => suffix === 'Left' ? 'Right' : 'Left') : name;
      rotate(mapped, angle, combatArms, input, motion);
    }
    if (paintedBody && combatArms) for (const hand of ['Left','Right']) {
      const arm = rig[`arm${hand}`];
      if (!arm) continue;
      const overlap = Math.min(1, Math.abs(arm.rotation.z));
      arm.position.x += (hand === 'Right' ? 1 : -1) * .018 * overlap;
      arm.position.y += .012 * overlap;
    }
    // Keeping the motion below the billboard prevents a root yaw from turning
    // a screen-space recoil or corpse offset toward a distant wall.
    poseRoot.rotation.set(0, 0, motion.body.rotation);
    poseRoot.scaling.set(motion.body.sx, motion.body.sy, 1);
    const bounds = transformedCutoutBounds(preparedAsset.silhouette, motion.body.rotation, motion.body.sx, motion.body.sy);
    const corpseCenter = motion.centerCorpse ? (bounds.left + bounds.right) * .5 * motion.corpseProgress : 0;
    poseRoot.position.set(motion.body.x - corpseCenter, motion.body.y - Math.min(0, bounds.bottom) + (motion.dead ? .012 : 0), 0);
    for (const mesh of meshes) { mesh.visibility = motion.opacity; mesh.isVisible = motion.opacity > .001; }
    muzzleAnchor = input.muzzleAnchor || null;
    rig.weaponArm = activeWeaponArm?.node || null;
    rig.presentation = { profile: motion.profile, phase: motion.phase, dead: motion.dead, opacity: motion.opacity, weaponHand: activeWeaponArm?.hand || null };
  };
  const getMuzzleWorldPosition = (normalizedAnchor = muzzleAnchor || source.muzzleAnchor) => {
    if (disposed) return null;
    root.computeWorldMatrix(true); visual.computeWorldMatrix(true); poseRoot.computeWorldMatrix(true);
    const authoredMuzzle = rig.weaponMuzzle || rig.muzzle;
    if (authoredMuzzle) { authoredMuzzle.computeWorldMatrix(true); return authoredMuzzle.getAbsolutePosition().clone(); }
    if (activeWeaponArm?.tip) {
      const { node, part, point } = activeWeaponArm.tip;
      let anchorPoint = point;
      if (Array.isArray(normalizedAnchor) && normalizedAnchor.length === 2 && normalizedAnchor.every(Number.isFinite)) {
        const pixels = part.contours.flat(), xs = pixels.map(value => value[0]), ys = pixels.map(value => value[1]);
        anchorPoint = [clamp(source.bounds[0] + normalizedAnchor[0] * source.bounds[2], Math.min(...xs), Math.max(...xs)),
          clamp(source.bounds[1] + normalizedAnchor[1] * source.bounds[3], Math.min(...ys), Math.max(...ys))];
      }
      node.computeWorldMatrix(true);
      return Vector3.TransformCoordinates(new Vector3((part.pivot[0] - anchorPoint[0]) * pixelScale, (part.pivot[1] - anchorPoint[1]) * pixelScale, .055), node.getWorldMatrix());
    }
    // A future authored muzzle can override this approximate painted hand/gun
    // anchor. It follows the actual mirror, lean and recoil rather than a butt pivot.
    const anchor = Array.isArray(normalizedAnchor) && normalizedAnchor.length === 2 && normalizedAnchor.every(Number.isFinite) ? normalizedAnchor : [.92, .49];
    const [x, y, width, height] = source.bounds;
    return Vector3.TransformCoordinates(new Vector3((source.origin[0] - (x + width * anchor[0])) * pixelScale,
      (source.origin[1] - (y + height * anchor[1])) * pixelScale, .055), poseRoot.getWorldMatrix());
  };
  animate();
  return { root, meshes, rig, model: { kind: 'illustrated-cutout', unitId }, source: 'illustrated-cutout', animate,
    getMuzzleWorldPosition,
    setSelected(value) { if (!disposed) root.metadata.selected = !!value; },
    dispose() { if (disposed) return; disposed = true; root.dispose(false, false); shared.release(); },
  };
}
