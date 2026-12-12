import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { Geometry } from '@babylonjs/core/Meshes/geometry.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import { actorWeaponProfile } from './hex3D.js';

export const COMBAT_EFFECT_SECONDS = .72;
const clamp = n => Math.min(1, Math.max(0, n));
const damageEvents = new Set(['physical', 'magic', 'true', 'attack']);
const paired = (a, b) => a.sourceUid === b.sourceUid && a.targetUid === b.targetUid && Math.abs(a.time - b.time) < .00001;
const shotKinds = new Set(['ballistic', 'energy', 'support', 'explosive', 'stealth']);
const INK = '#3b2b30', CREAM = '#fff9dd';
const PALETTE = {
  ballistic: '#ffbb30', explosive: '#ff812b', energy: '#ff5542', radiation: '#c3ed45',
  support: '#54e4ab', stealth: '#bd9cff', melee: '#ffa445', impact: '#ffd369',
  heal: '#47eb93', revive: '#71ffaf', ability: '#49dade', death: '#d3af81',
};

/** Prefer the event's actual attack mode over a dual-range actor's current pose. */
export function combatEffectKind(event, source) {
  if (['heal', 'revive', 'death', 'ability'].includes(event.type)) return event.type;
  if (!damageEvents.has(event.type)) return null;
  if (event.cause === 'impact' || event.type !== 'attack' && event.cause !== 'attack') return 'impact';
  const profile = actorWeaponProfile(source?.unit || source || {});
  const mode = event.attackMode || profile.attackMode;
  if (mode === 'melee' || event.projectile === false) return 'melee';
  const family = event.weaponType || profile.weaponType;
  const prop = event.weaponKind || profile.weaponKind;
  if (family === 'energy' || ['energy', 'arcane', 'radiation'].includes(prop)) return 'energy';
  if (family === 'healer' || prop === 'medical') return 'support';
  if (family === 'explosive' || prop === 'launcher') return 'explosive';
  if (family === 'stealth' || prop === 'stealth') return 'stealth';
  return 'ballistic';
}

// One draw per moving part. All ink, enamel and highlights live in the same
// vertex-colored mesh. Keys use only fixed silhouettes and palette entries.
const art = new Map();
function graphic(scene, name, id, draw) {
  const mesh = new Mesh(name, scene);
  let geometry = scene.getGeometryById(id);
  if (!geometry) {
    if (!art.has(id)) {
      const positions = [], indices = [], colors = [];
      const polygon = (hex, points) => {
        const color = Color3.FromHexString(hex), first = positions.length / 3;
        for (const [x, y] of points) {
          positions.push(x, y, 0);
          colors.push(color.r, color.g, color.b, 1);
        }
        for (let i = 2; i < points.length; i++) indices.push(first, first + i - 1, first + i);
      };
      draw(polygon);
      const normals = positions.map((_, i) => i % 3 === 2 ? -1 : 0);
      art.set(id, Object.assign(new VertexData(), { positions, indices, colors, normals }));
    }
    geometry = new Geometry(id, scene, art.get(id));
  }
  geometry.applyToMesh(mesh);
  mesh.billboardMode = Mesh.BILLBOARDMODE_ALL;
  return mesh;
}

function burst(fill, color, muzzle, critical) {
  // Asymmetric eight-point ink rosette. The long ray on a muzzle points downrange.
  const rays = muzzle ? [1.9, .72, .92, .54, .46, .54, .94, .66] : [1, .8, 1.1, .62, 1.13, .65, .97, .79];
  for (const [tone, radius] of [[INK, .29], [color, .24], [CREAM, .155]]) {
    const points = Array.from({ length: 16 }, (_, i) => {
      const a = i * Math.PI / 8, r = radius * (i % 2 ? .4 : rays[i / 2]);
      return [r * Math.cos(a), r * Math.sin(a)];
    });
    fill(tone, [[0, 0], ...points, points[0]]);
  }
  if (critical) for (let i = 0; i < 4; i++) {
    const angle = .34 + i * Math.PI / 2, x = Math.cos(angle), y = Math.sin(angle);
    fill('#ff6236', [[x * .23, y * .23], [x * .38 - y * .044, y * .38 + x * .044],
      [x * .52, y * .52], [x * .38 + y * .044, y * .38 - x * .044]]);
  }
}

function streak(fill, color, beam) {
  for (const [tone, half] of [[INK, .049], [color, .038], [CREAM, .015]]) {
    const tail = beam ? half : 0;
    fill(tone, [[-.5, -tail], [.43, -half], [.5, 0], [.43, half], [-.5, tail]]);
  }
}

// A variable-width ribbon lets a fast swing read at the same distance as the
// fighters. Collapsed tips retain the curved brush silhouette as it fades.
function arc(fill, color, start, end, rx, ry, width, dx = 0, rotation = 0, steps = 14) {
  const c = Math.cos(rotation), s = Math.sin(rotation);
  let prev;
  for (let i = 0; i <= steps; i++) {
    const p = i / steps, angle = start + (end - start) * p;
    const half = width * Math.sin(Math.PI * p);
    const pair = [-half, half].map(offset => {
      const x = (rx + offset) * Math.cos(angle), y = (ry + offset) * Math.sin(angle);
      return [dx + x * c - y * s, x * s + y * c];
    });
    if (prev) fill(color, [prev[0], prev[1], pair[1], pair[0]]);
    prev = pair;
  }
}

function soundWave(fill, color) {
  for (let i = 0; i < 3; i++) {
    const r = .2 + i * .16;
    for (const [tone, width] of [[INK, .054], [color, .035]]) {
      arc(fill, tone, -1.05, 1.05, r, r, width, -.33, 0, 10);
    }
  }
}

function sweep(fill, style) {
  const claw = style === 'claws', heavy = style === 'heavy';
  if (style === 'bite') {
    for (const sign of [-1, 1]) for (const [tone, r] of [[INK, .31], [CREAM, .26]]) {
      const middle = [0, sign * r * .54];
      fill(tone, [middle, [-r, sign * r], [r * .75, sign * r * .81]]);
      fill(tone, [middle, [-r, sign * r], [-r * .55, sign * r * .17]]);
      fill(tone, [middle, [r * .75, sign * r * .81], [r * .61, sign * r * .12]]);
    }
    return;
  }
  const width = claw ? .042 : heavy ? .105 : .068;
  for (const x of claw ? [-.18, 0, .18] : [0]) {
    for (const [color, factor] of [[INK, 1.24], ['#ffa443', 1], [CREAM, .65]]) {
      arc(fill, color, -1.36, 1.58, claw ? .24 : .51, .64, width * factor, x - (claw ? .21 : .42));
    }
    if (!claw) arc(fill, CREAM, -.93, 1.29, .65, .76, .023, -.42);
  }
}

function pulse(fill, color) {
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2;
    arc(fill, color, a + .04, a + 1.53, .6, .6, .042, 0, 0, 8);
  }
}

function emblem(fill, kind, color) {
  if (kind === 'ability') {
    for (const angle of [0, Math.PI / 3, -Math.PI / 3]) {
      arc(fill, INK, 0, Math.PI * 2, .37, .145, .044, 0, angle, 24);
      arc(fill, color, 0, Math.PI * 2, .37, .145, .025, 0, angle, 24);
    }
    fill(CREAM, [[-.09, 0], [0, .09], [.09, 0], [0, -.09]]);
    return;
  }
  for (const [tone, r] of [[INK, .22], [color, .184]]) {
    const w = r * .42;
    fill(tone, [[-r, -w], [r, -w], [r, w], [-r, w]]);
    fill(tone, [[-w, -r], [w, -r], [w, r], [-w, r]]);
  }
  if (kind === 'revive') for (const y of [-.3, -.43]) {
    fill(CREAM, [[-.17, y - .09], [0, y], [.17, y - .09], [.17, y - .16], [0, y - .08], [-.17, y - .16]]);
  }
}

function puff(fill) {
  for (const [tone, r] of [['#927456', .13], ['#e4c99d', .101]]) {
    fill(tone, [[-r, 0], [-.7*r, .68*r], [0, r], [.82*r, .75*r], [r, 0], [.6*r, -.51*r], [-.6*r, -.44*r]]);
  }
}

/** All transforms are sampled from posed anchors and event age, including after a seek. */
export function createCombatEffect(scene, { key, event, events, source, target, material }) {
  if (!target) return null;
  const kind = combatEffectKind(event, source);
  if (!kind) return null;
  const profile = actorWeaponProfile(source?.unit || source || {});
  const prop = event.weaponKind || profile.weaponKind;
  const color = prop === 'radiation' && (kind === 'energy' || kind === 'ability') ? PALETTE.radiation : PALETTE[kind];
  const shot = shotKinds.has(kind), melee = kind === 'melee', death = kind === 'death';
  const miss = (shot || melee) && !!events?.some(other => other.type === 'dodge' && paired(event, other));
  const beam = kind === 'energy', automatic = shot && ['smg', 'minigun'].includes(prop);
  const sonic = prop === 'microphone';
  const heavy = ['bat', 'hammer', 'club', 'fist'].includes(prop);
  const style = heavy ? 'heavy' : ['bite', 'claws'].includes(prop) ? prop : 'swing';
  const travel = automatic ? .062 : beam ? .046 : sonic || kind === 'explosive' ? .12 : .09;
  const meshes = [];
  const ink = material('combat-fx-ink', '#ffffff', { unlit: true });
  const add = (role, variant, draw) => {
    const name = role === 'pulse' || kind === 'impact' ? 'fx' : role;
    const mesh = graphic(scene, `${name}-${key}`, `combat:${role}:${variant}`, draw);
    mesh.material = ink; mesh.isPickable = false; mesh.receiveShadows = false;
    mesh.metadata = { kind: 'combat-effect', effect: kind, role, sourceUid: event.sourceUid, targetUid: event.targetUid };
    meshes.push(mesh);
    return mesh;
  };
  const flash = shot && add('muzzle', color, fill => burst(fill, color, true, false));
  const tracer = shot && add('tracer', sonic ? 'sound' + color : color, fill => {
    if (sonic) soundWave(fill, color);
    else streak(fill, color, beam);
  });
  const slash = melee && add('slash', style, fill => sweep(fill, style));
  const spark = !miss && (shot || melee || kind === 'impact') &&
    add('impact', color + !!event.isCrit, fill => burst(fill, color, false, event.isCrit));
  const special = ['ability', 'heal', 'revive'].includes(kind);
  const ring = (special || death) && add('pulse', color, fill => pulse(fill, color));
  if (ring) { ring.billboardMode = Mesh.BILLBOARDMODE_NONE; ring.rotation.x = Math.PI / 2; }
  const symbol = special && add('emblem', kind + color, fill => emblem(fill, kind, color));
  const dust = death ? Array.from({ length: 3 }, () => add('dust', 'puff', puff)) : [];
  const from = new Vector3(), to = new Vector3();
  const duration = special || death ? COMBAT_EFFECT_SECONDS : automatic ? .43 : melee ? .33 : kind === 'impact' ? .18 : .32;
  let disposed = false;
  const update = age => {
    if (disposed) return;
    const active = age >= 0 && age <= duration;
    for (const mesh of meshes) mesh.setEnabled(active);
    if (!active) return;

    const camera = scene.activeCamera;
    const right = camera?.getDirection(Vector3.Right()) || Vector3.Right();
    const up = camera?.getDirection(Vector3.Up()) || Vector3.Up();
    // A small camera-axis offset clears the painted torso without moving the
    // contact point in the orthographic projection or covering other fighters.
    const bias = (camera?.getDirection(Vector3.Forward()) || Vector3.Forward()).scale(-.32);
    const height = target.standingHeight || target.modelHeight || 2.4;
    to.copyFrom(target.position || Vector3.Zero()); to.y += height * .47;
    from.copyFrom(source?.position || target.position || Vector3.Zero());
    const direction = to.subtract(from); direction.y = 0;
    const side = Vector3.Dot(direction, right) < 0 ? -1 : 1;
    if (miss) { to.addInPlace(right.scale(side * .6)); to.y += height * .14; }

    const shotAge = automatic ? age - Math.min(2, Math.floor(age / .09)) * .09 : age;
    const impactAge = shot ? shotAge - travel : melee ? age - .045 : age;
    if (shot) {
      const muzzle = source?.model?.getMuzzleWorldPosition?.();
      if (muzzle && [muzzle.x, muzzle.y, muzzle.z].every(Number.isFinite)) from.copyFrom(muzzle);
      else {
        from.addInPlace(direction.normalize().scale(.42));
        from.y += (source?.standingHeight || source?.modelHeight || 2.4) * .51;
      }
      const delta = to.subtract(from), x = Vector3.Dot(delta, right), y = Vector3.Dot(delta, up);
      const angle = Math.atan2(y, x);
      const fade = clamp(1 - shotAge / (automatic ? .077 : .14));
      flash.position.copyFrom(from).addInPlace(bias);
      flash.rotation.z = angle;
      flash.visibility = fade * (kind === 'stealth' ? .55 : 1);
      flash.scaling.setAll((sonic || kind === 'stealth' ? .56 : automatic ? .76 : 1) * (.68 + .32 * fade));

      const head = beam ? 1 : clamp(.14 + .86 * shotAge / travel);
      const tail = clamp((shotAge - (beam ? .08 : travel * .62)) / travel);
      const width = beam ? 1.28 : kind === 'stealth' ? .57 : profile.role === 'sniper' ? .78 : 1;
      tracer.rotation.z = angle;
      Vector3.LerpToRef(from, to, sonic ? head : (head + tail) / 2, tracer.position);
      tracer.position.addInPlace(bias);
      if (sonic) tracer.scaling.setAll(.6 + .48 * head);
      else tracer.scaling.set(Math.max(.001, Math.hypot(x, y) * (head - tail)), width * (1 - .6 * tail), 1);
      tracer.visibility = clamp(2 * (1 - tail)) * (kind === 'stealth' ? .64 : 1);
    }
    if (slash) {
      const sweepTime = 1 - (1 - clamp(age / .24)) ** 2;
      const size = heavy || style === 'claws' ? 1.08 : .88;
      slash.position.copyFrom(to).addInPlace(bias).addInPlace(right.scale(side * (.36 * sweepTime - .22)));
      slash.rotation.z = side * (.62 - 1.36 * sweepTime);
      slash.scaling.set(side * size, size * (style === 'bite' ? 1 - .75 * sweepTime : 1), 1);
      slash.visibility = clamp(1 - (age - .07) / .26);
    }
    if (spark) {
      const t = clamp(impactAge / (automatic ? .085 : .18));
      const weight = event.isCrit || kind === 'explosive' ? 1.43 : kind === 'impact' ? .6 : automatic ? .8 : 1;
      spark.position.copyFrom(to).addInPlace(bias);
      spark.rotation.z = side * (.24 + t * .48);
      spark.visibility = clamp(1 + impactAge / .032) * (1 - t * t);
      spark.scaling.setAll(weight * (.68 + .48 * Math.sin(Math.PI * t)));
    }
    if (ring) {
      const t = clamp(death ? (age - .29) / .43 : age / COMBAT_EFFECT_SECONDS);
      ring.position.copyFrom(target.position); ring.position.y += .045;
      ring.scaling.setAll(.54 + .86 * (1 - (1 - t) ** 2));
      ring.visibility = (death && !t ? 0 : .78) * (1 - t);
      if (symbol) {
        symbol.position.copyFrom(to).addInPlace(bias);
        symbol.position.y += height * (.28 * t - .1);
        symbol.rotation.z = kind === 'ability' ? t * 1.5 : 0;
        symbol.visibility = clamp((1 - t) * 2.4);
        symbol.scaling.setAll((kind === 'revive' ? 1.25 : 1) * (.72 + .38 * Math.sin(t * Math.PI)));
      }
      dust.forEach((mesh, i) => {
        const angle = i * Math.PI * 2 / 3 + .3;
        mesh.position.copyFrom(target.position).addInPlace(new Vector3(
          Math.cos(angle) * (.15 + t * .5), .06 + Math.sin(t * Math.PI) * .19, Math.sin(angle) * (.15 + t * .5)));
        mesh.visibility = t > 0 ? 1 - t : 0; mesh.scaling.setAll(1 + t * .65);
      });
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
  if (damageEvents.has(event.type) && !event.renderOnly && events.some(other => other.type === 'attack' && paired(event, other))) return false;
  return ['physical', 'magic', 'true', 'heal', 'revive', 'death', 'ability'].includes(event.type);
}
