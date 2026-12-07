import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { Scene } from '@babylonjs/core/scene.js';
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera.js';
import { Camera } from '@babylonjs/core/Cameras/camera.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { BASE } from '../baseUrl.js';
import roster from '../data/illustratedRoster.json';
import { createIllustratedCutout } from '../threeD/illustratedCutout.js';
import { cutoutAttackProfile } from '../threeD/illustratedMotion.js';

let engine, scene, camera;
const assets = new Map();
beforeEach(() => {
  engine = new NullEngine(); scene = new Scene(engine);
  camera = new ArcRotateCamera('motion-camera', Math.PI / 2, 1.1, 18, new Vector3(0,1,0), scene);
  camera.mode = Camera.ORTHOGRAPHIC_CAMERA;
  camera.getViewMatrix(true);
});
afterEach(() => { scene.dispose(); engine.dispose(); });
function character(unitId, uid = unitId, stars = 1) {
  if (!assets.has(unitId)) assets.set(unitId, { ...roster[unitId], url: `${BASE}/${roster[unitId].url}` });
  return createIllustratedCutout(scene, { asset: assets.get(unitId), unitId, uid, stars, cameraFacing: true,
    textureFactory: (_url, target) => new Texture(null, target) });
}
const pose = model => [
  ...model.rig.pose.position.asArray(), ...model.rig.pose.rotation.asArray(), ...model.rig.pose.scaling.asArray(),
  ...Object.values(model.rig.parts).flatMap(node => [...node.position.asArray(), ...node.rotation.asArray()]),
  ...model.meshes.map(mesh => mesh.visibility),
];
function actualBounds(model) {
  model.root.computeWorldMatrix(true); model.rig.visual.computeWorldMatrix(true); model.rig.pose.computeWorldMatrix(true);
  let bottom = Infinity, left = Infinity, right = -Infinity;
  for (const mesh of model.meshes) {
    const m = mesh.computeWorldMatrix(true).m, positions = mesh.getVerticesData('position');
    for (let i = 0; i < positions.length; i += 3) {
      const x = positions[i] * m[0] + positions[i + 1] * m[4] + positions[i + 2] * m[8] + m[12];
      const y = positions[i] * m[1] + positions[i + 1] * m[5] + positions[i + 2] * m[9] + m[13];
      bottom = Math.min(bottom, y); left = Math.min(left, x); right = Math.max(right, x);
    }
  }
  return { bottom, centerX: (left + right) / 2 };
}

describe('painted weapon and death presentation', () => {
  it('uses real attack range before carried props and covers every catalog weapon family', () => {
    const families = ['medical','bite','minigun','rifle','microphone','energy','musket','wrench','bat','pistol','knife','radiation','club','fist','hammer','smg','claws'];
    for (const weaponKind of families) {
      const ranged = cutoutAttackProfile({ attackMode: 'ranged', weaponKind, weaponType: weaponKind === 'hammer' ? 'energy' : undefined });
      expect(ranged.mode, weaponKind).toBe('ranged'); expect(ranged.duration, weaponKind).toBeGreaterThan(.3);
      expect(cutoutAttackProfile({ attackMode: 'melee', weaponKind }).mode, weaponKind).toBe('melee');
    }
    expect(cutoutAttackProfile({ attackMode: 'ranged', weaponKind: 'medical' }).name).toBe('medical');
    expect(cutoutAttackProfile({ attackMode: 'ranged', weaponKind: 'microphone' }).name).toBe('sonic');
    expect(cutoutAttackProfile({ attackMode: 'ranged', weaponKind: 'radiation' }).name).toBe('radiation');
    expect(cutoutAttackProfile({ attackMode: 'ranged', weaponKind: 'hammer', weaponType: 'energy' }).name).toBe('energy');
  });

  it('distinguishes firearm recoil from swings, heavy slams and bites while keeping support limbs together', () => {
    const model = character('cross');
    model.animate({ action: 'attack', attackAge: 0, attackMode: 'ranged', weaponKind: 'rifle', aimSign: 1 });
    const recoil = pose(model);
    expect(model.rig.pose.position.x).toBeGreaterThan(.07);
    expect(model.rig.pose.rotation.z).toBeLessThan(0);
    model.animate({ action: 'attack', attackAge: 0, attackMode: 'melee', weaponKind: 'bat', aimSign: 1 });
    const swing = pose(model);
    expect(model.rig.pose.position.x).toBeLessThan(-.15); expect(model.rig.pose.rotation.z).toBeGreaterThan(.1);
    model.animate({ action: 'attack', attackAge: 0, attackMode: 'melee', weaponKind: 'hammer' }); const slam = pose(model);
    model.animate({ action: 'attack', attackAge: 0, attackMode: 'melee', weaponKind: 'bite' }); const bite = pose(model);
    expect(recoil).not.toEqual(swing); expect(swing).not.toEqual(slam); expect(slam).not.toEqual(bite);
    expect(model.rig.pose.position.x).toBeLessThan(-.2);
    expect(Math.abs(model.rig.weaponArm.rotation.z)).toBeGreaterThan(.7);
    for (const [name, node] of Object.entries(model.rig.parts)) {
      if (!/arm|leg|tail/.test(name) || node === model.rig.weaponArm || node.isDescendantOf(model.rig.weaponArm)) continue;
      expect(node.rotation.asArray(), name).toEqual([0,0,0]);
    }
    const impulses = ['energy', 'pistol', 'rifle', 'shotgun'].map(weaponKind => {
      model.animate({ action: 'attack', attackAge: 0, attackMode: 'ranged', weaponKind }); return model.rig.pose.position.x;
    });
    expect(new Set(impulses).size).toBe(4);
    model.dispose();
  });

  it('reconstructs event-relative poses after backward seeks and cycles gallery firing without events', () => {
    const model = character('preston'); model.root.position.set(3,.16,-2); model.root.rotation.y = .91;
    const event = { action: 'attack', attackAge: .07, attackMode: 'ranged', weaponKind: 'musket', aimSign: -1 };
    model.animate({ ...event, time: 20 }); const shot = pose(model);
    expect(model.rig.pose.scaling.x).toBe(-1);
    model.animate({ action: 'death', alive: false, deathAge: .9, time: 70 });
    model.animate({ ...event, time: 3 }); expect(pose(model)).toEqual(shot);
    model.animate({ action: 'attack', weaponKind: 'musket', attackMode: 'ranged', time: 1 }); const first = pose(model);
    model.animate({ action: 'attack', weaponKind: 'musket', attackMode: 'ranged', time: 1.16 }); expect(pose(model)).not.toEqual(first);
    model.animate({ action: 'hit', hitAge: .01, time: 2 }); const hit = Math.abs(model.rig.pose.position.x);
    model.animate({ action: 'hit', hitAge: .31, time: 2 }); expect(Math.abs(model.rig.pose.position.x)).toBeLessThan(hit * .1);
    expect(model.root.position.asArray()).toEqual([3,.16,-2]); expect(model.root.rotation.y).toBe(.91);
    model.dispose();
  });

  it('grounds every roster corpse near its own tile and fades per instance without affecting live copies', () => {
    for (const [index, id] of Object.keys(roster).entries()) {
      const model = character(id, `death-${id}`, 3); model.root.position.set(2,.16,-3); model.root.rotation.y = .8;
      model.animate({ action: 'death', alive: false, deathAge: .7, aimSign: index % 2 ? 1 : -1, killerWeaponType: ['ballistic','energy','explosive'][index % 3] });
      const bounds = actualBounds(model);
      expect(bounds.bottom, `${id} corpse floor`).toBeCloseTo(.16 + .012 * model.root.scaling.y, 3);
      expect(bounds.centerX, `${id} own tile`).toBeCloseTo(2, 2);
      expect(model.root.position.asArray(), id).toEqual([2,.16,-3]);
      model.animate({ action: 'death', alive: false, deathAge: 1.3 });
      expect(model.meshes.every(mesh => mesh.visibility === 0 && !mesh.isVisible), id).toBe(true);
      model.animate({ action: 'revive', alive: true, time: 2 });
      expect(model.meshes.every(mesh => mesh.visibility === 1 && mesh.isVisible), id).toBe(true);
      expect(Math.abs(model.rig.pose.scaling.x), id).toBe(1); expect(model.rig.pose.scaling.y, id).toBe(1);
      model.dispose();
    }
    const dead = character('preston', 'dead-copy'), live = character('preston', 'live-copy');
    expect(dead.meshes[0].material).toBe(live.meshes[0].material);
    dead.animate({ alive: false, action: 'death', deathAge: 1.4 });
    expect(live.meshes.every(mesh => mesh.visibility === 1 && mesh.isVisible)).toBe(true);
    expect(live.meshes[0].material.alpha).toBe(1);
    dead.dispose(); live.dispose();
  });

  it('keeps the muzzle anchor attached to mirrored recoil and preserves billboard orientation', () => {
    const model = character('nick'); model.root.position.set(4,.16,-2); model.root.rotation.y = 1.1;
    model.animate({ action: 'attack', attackAge: 0, attackMode: 'ranged', weaponKind: 'pistol', aimSign: 1 });
    const right = model.getMuzzleWorldPosition();
    model.animate({ action: 'attack', attackAge: 0, attackMode: 'ranged', weaponKind: 'pistol', aimSign: -1 });
    const left = model.getMuzzleWorldPosition();
    expect(right.asArray().every(Number.isFinite)).toBe(true); expect(left.asArray().every(Number.isFinite)).toBe(true);
    expect(Vector3.Distance(left, right)).toBeGreaterThan(.5);
    for (const alpha of [0, Math.PI / 4, Math.PI / 2]) {
      camera.alpha = alpha; camera.getViewMatrix(true); model.rig.visual.computeWorldMatrix(true);
      const front = Vector3.TransformNormal(new Vector3(0,0,1), model.rig.visual.getWorldMatrix()).normalize();
      // Game sprites remain parallel to the orthographic viewing plane, rather
      // than aiming toward the camera's physical position from each tile.
      const towardCamera = camera.position.subtract(camera.target); towardCamera.y = 0; towardCamera.normalize();
      expect(Vector3.Dot(front, towardCamera)).toBeGreaterThan(.98);
    }
    model.dispose(); expect(model.getMuzzleWorldPosition()).toBeNull();
  });

  it('lifts the painted gun barrel with its authored arm and leaves the other arm at rest', () => {
    for (const [id, hand] of [['glory','Right'], ['ingram','Left'], ['nick','Left']]) {
      const model = character(id), support = model.rig[`arm${hand === 'Right' ? 'Left' : 'Right'}`];
      const supportRest = support.position.asArray(), barrelRest = model.getMuzzleWorldPosition();
      model.animate({ action: 'attack', attackAge: 0, attackMode: 'ranged', weaponKind: 'rifle' });
      const barrelRaised = model.getMuzzleWorldPosition();
      expect(model.rig.weaponArm, id).toBe(model.rig[`arm${hand}`]);
      expect(model.rig.weaponArm.rotation.z, id).toBeLessThan(-.7);
      expect(barrelRaised.y - barrelRest.y, `${id} barrel raised`).toBeGreaterThan(.2);
      expect(support.rotation.asArray(), `${id} support contour`).toEqual([0,0,0]);
      expect(support.position.asArray(), `${id} support seam`).toEqual(supportRest);
      // Removing only the arm rotation must bring the muzzle back with the gun;
      // a body-space VFX anchor would remain at the same point.
      model.rig.weaponArm.rotation.z = 0;
      const unraised = model.getMuzzleWorldPosition();
      expect(Vector3.Distance(unraised, barrelRaised), `${id} arm-attached muzzle`).toBeGreaterThan(.5);
      model.dispose();
    }
  });
});
