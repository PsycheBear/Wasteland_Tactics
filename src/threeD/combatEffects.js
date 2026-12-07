import { Vector3, Quaternion } from '@babylonjs/core/Maths/math.vector.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder.js';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder.js';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder.js';
import { CreateLineSystem } from '@babylonjs/core/Meshes/Builders/linesBuilder.js';
import { getWeaponType } from '../data/unitTypes.js';
import { UNIT_DATABASE } from '../data/units.js';

export const COMBAT_EFFECT_SECONDS = .72;
const clamp = (n, min = 0, max = 1) => Math.min(max, Math.max(min, n));
const damageEvents = new Set(['physical', 'magic', 'true', 'attack']);
const worldPosition = actor => actor?.position?.clone() || new Vector3();

/** Attack tracers belong to shots, never to a melee damage or periodic tick. */
export function combatEffectKind(event, source) {
  if (['heal', 'revive', 'death', 'ability'].includes(event.type)) return event.type;
  if (!damageEvents.has(event.type)) return null;
  if (event.type !== 'attack' && event.cause !== 'attack') return 'impact';
  if (event.cause === 'impact' || event.projectile === false && event.cause !== 'attack') return 'impact';
  const unit = source?.unit || source || {};
  const def = UNIT_DATABASE[unit.modelId || unit.id] || {};
  const mode = unit.attackMode || unit._effectiveRange || (unit.attackRange === 1 ? 'melee' : null) || def.range;
  if (mode === 'melee' || event.projectile === false) return 'melee';
  const weapon = event.weaponType || unit.weaponType || getWeaponType(unit.modelId || unit.id);
  if (weapon === 'energy' || event.weaponKind === 'energy' || event.weaponKind === 'arcane') return 'energy';
  if (weapon === 'healer' || event.weaponKind === 'medical') return 'support';
  if (weapon === 'explosive' || event.weaponKind === 'launcher') return 'explosive';
  if (weapon === 'stealth' || event.weaponKind === 'stealth') return 'stealth';
  if (unit.role === 'sniper' || event.weaponKind === 'sniper' || event.weaponKind === 'rifle' || event.weaponKind === 'musket') return 'ballistic';
  return 'ballistic';
}

function star(scene, name, material) {
  const mesh = new Mesh(name, scene), data = new VertexData();
  const positions = [0, 0, 0], indices = [];
  for (let i = 0; i < 12; i++) {
    const angle = i * Math.PI / 6, radius = i % 2 ? .065 : .19;
    positions.push(Math.cos(angle) * radius, Math.sin(angle) * radius, 0);
    indices.push(0, i + 1, (i + 1) % 12 + 1);
  }
  data.positions = positions; data.indices = indices; data.normals = positions.map((_, i) => i % 3 === 2 ? -1 : 0);
  data.applyToMesh(mesh); mesh.material = material; mesh.billboardMode = Mesh.BILLBOARDMODE_ALL;
  return mesh;
}

function segment(mesh, from, to, thickness) {
  const delta = to.subtract(from), length = delta.length();
  mesh.position.copyFrom(from).addInPlace(to).scaleInPlace(.5);
  mesh.scaling.set(thickness, Math.max(.001, length), thickness);
  mesh.rotationQuaternion ||= Quaternion.Identity();
  Quaternion.FromUnitVectorsToRef(Vector3.Up(), length > .0001 ? delta.scale(1 / length) : Vector3.Up(), mesh.rotationQuaternion);
}

/** Small local geometry, shared materials, and event-age sampling keep replay seeks exact. */
export function createCombatEffect(scene, { key, event, source, target, material }) {
  if (!target) return null;
  const kind = combatEffectKind(event, source);
  if (!kind) return null;
  const meshes = [];
  const color = kind === 'energy' ? '#e77c4c' : kind === 'support' || kind === 'heal' || kind === 'revive' ? '#92d6a0'
    : kind === 'ability' ? '#8ccbd0' : kind === 'stealth' ? '#b78cff' : kind === 'death' ? '#aa9a7b' : '#f6d58d';
  const mat = material(`combat-fx-${color}`, color, { unlit: true });
  const white = material('combat-fx-core', '#fff1c8', { unlit: true });
  const add = (mesh, role, ownMaterial = mat) => {
    mesh.material = ownMaterial; mesh.isPickable = false; mesh.receiveShadows = false;
    mesh.metadata = { kind: 'combat-effect', effect: kind, role, sourceUid: event.sourceUid, targetUid: event.targetUid };
    meshes.push(mesh); return mesh;
  };
  const from = worldPosition(source || target), to = worldPosition(target);
  const direction = to.subtract(from); direction.y = 0;
  if (direction.lengthSquared() < .001) direction.set(0, 0, -1);
  direction.normalize();
  const sourceHeight = source?.standingHeight || source?.modelHeight || 2.4;
  const targetHeight = target.standingHeight || target.modelHeight || 2.4;
  const muzzle = source?.model?.getMuzzleWorldPosition?.();
  if (muzzle && [muzzle.x, muzzle.y, muzzle.z].every(Number.isFinite)) from.copyFrom(muzzle);
  else from.addInPlace(direction.scale(.42)).addInPlace(new Vector3(0, sourceHeight * .51, 0));
  to.y += targetHeight * .48;
  let flash = null, tracer = null, spark = null, slash = null, ring = null;
  const dust = [];
  const sniper = source?.unit?.role === 'sniper' || ['rifle', 'musket', 'sniper'].includes(event.weaponKind);
  if (['ballistic', 'energy', 'support', 'explosive', 'stealth'].includes(kind)) {
    flash = add(star(scene, `muzzle-${key}`, white), 'muzzle', white); flash.position.copyFrom(from);
    tracer = add(CreateCylinder(`tracer-${key}`, { height: 1, diameter: 1, tessellation: 5 }, scene), 'tracer');
    spark = add(star(scene, `impact-${key}`, mat), 'impact'); spark.position.copyFrom(to);
  } else if (kind === 'melee') {
    const lines = [1, .72].map((scale, index) => Array.from({ length: 9 }, (_, i) => {
      const angle = -.8 + i / 8 * 2.3;
      return new Vector3(Math.cos(angle) * .45 * scale, Math.sin(angle) * .48 * scale, index * .015);
    }));
    slash = CreateLineSystem(`slash-${key}`, { lines, useVertexAlpha: true }, scene);
    slash.color = Color3.FromHexString('#fff0c9'); slash.alpha = .9; slash.billboardMode = Mesh.BILLBOARDMODE_ALL;
    slash.isPickable = false; slash.metadata = { kind: 'combat-effect', effect: kind, role: 'slash' };
    slash.position.copyFrom(to); meshes.push(slash);
    spark = add(star(scene, `strike-${key}`, white), 'impact', white); spark.position.copyFrom(to);
  } else {
    ring = add(CreateTorus(`fx-${key}`, { diameter: .7, thickness: .045, tessellation: 24 }, scene), 'pulse');
    ring.position.copyFrom(worldPosition(target)); ring.position.y += kind === 'death' ? .035 : .12;
    if (kind === 'impact') { ring.position.copyFrom(to); ring.rotation.x = Math.PI / 2; }
    if (kind === 'death') for (let i = 0; i < 5; i++) {
      const particle = add(CreateSphere(`dust-${key}-${i}`, { diameter: .12, segments: 4 }, scene), 'dust');
      dust.push({ mesh: particle, angle: i * Math.PI * 2 / 5 + .3, origin: worldPosition(target) });
    }
  }
  let disposed = false;
  const update = age => {
    if (disposed) return;
    const t = clamp(age / COMBAT_EFFECT_SECONDS), inWindow = age >= 0 && age <= COMBAT_EFFECT_SECONDS;
    for (const mesh of meshes) mesh.setEnabled(inWindow);
    if (!inWindow) return;
    if (flash) {
      const burst = source?.unit?.weaponKind === 'minigun' || source?.unit?.weaponKind === 'smg';
      const flashAge = burst && age < .26 ? age % .085 : age;
      const posedMuzzle = age < (burst ? .28 : .12) && source?.model?.getMuzzleWorldPosition?.();
      if (posedMuzzle && [posedMuzzle.x, posedMuzzle.y, posedMuzzle.z].every(Number.isFinite)) from.copyFrom(posedMuzzle);
      flash.position.copyFrom(from);
      flash.visibility = clamp(1 - flashAge / (kind === 'stealth' ? .08 : .115)) * (kind === 'stealth' ? .7 : 1);
      flash.scaling.setAll((kind === 'stealth' ? .55 : .8) + clamp(flashAge / .1) * .6);
      const travel = burst ? .08 : kind === 'energy' ? .10 : sniper ? .28 : kind === 'stealth' ? .14 : .18;
      const shotAge = burst && age < .26 ? age % .085 : age;
      const head = Vector3.Lerp(from, to, clamp(shotAge / travel));
      const tail = Vector3.Lerp(from, to, clamp((shotAge - (kind === 'energy' ? .1 : sniper ? .08 : .045)) / travel));
      segment(tracer, tail, head, kind === 'energy' ? .055 : sniper ? .028 : kind === 'stealth' ? .022 : .035);
      tracer.visibility = age < (burst ? .28 : travel + .10) ? (kind === 'stealth' ? .65 : 1) : 0;
      spark.visibility = clamp(1 - Math.abs(age - travel) / .12); spark.scaling.setAll(.6 + t);
    }
    if (slash) { slash.alpha = clamp(1 - age / .34) * .9; slash.scaling.setAll(.6 + clamp(age / .3) * .7); }
    if (spark && !flash) { spark.visibility = clamp(1 - Math.abs(age - .10) / .13); spark.scaling.setAll(.6 + t * 1.2); }
    if (ring) { ring.scaling.setAll(.5 + t * 1.8); ring.visibility = (1 - t) * .65; }
    for (const { mesh, origin, angle } of dust) {
      mesh.position.copyFrom(origin).addInPlace(new Vector3(Math.cos(angle) * t * .5, .04 + Math.sin(t * Math.PI) * .19, Math.sin(angle) * t * .5));
      mesh.visibility = 1 - t; mesh.scaling.setAll(1 + t * .6);
    }
  };
  update(0);
  return { event, kind, meshes, from, to, update, dispose() { if (disposed) return; disposed = true; meshes.forEach(mesh => mesh.dispose()); } };
}

/** Lab records attack + damage at the same instant. Show a single shot for that pair. */
export function shouldRenderCombatEffect(event, events = [], options = {}) {
  const abilityLike = ['heal', 'revive', 'ability'].includes(event.type);
  if (options.abilityVfx === false && abilityLike) return false;
  if (options.particleFx === false && !abilityLike && event.type !== 'death') return false;
  if (options.reducedAnimations && event.type === 'death') return false;
  if (event.type === 'attack') return true;
  if (damageEvents.has(event.type) && !event.renderOnly && events.some(other => other.type === 'attack'
    && other.sourceUid === event.sourceUid && other.targetUid === event.targetUid && Math.abs(other.time - event.time) < .00001)) return false;
  return ['physical', 'magic', 'true', 'heal', 'revive', 'death', 'ability'].includes(event.type);
}
