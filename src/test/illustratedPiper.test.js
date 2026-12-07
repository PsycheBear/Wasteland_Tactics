import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { Scene } from '@babylonjs/core/scene.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { createShelterCharacter } from '../threeD/characters.js';
import { createIllustratedPiper } from '../threeD/illustratedPiper.js';

let engine, scene;
beforeEach(() => { engine = new NullEngine(); scene = new Scene(engine); });
afterEach(() => { scene.dispose(); engine.dispose(); });
const snapshot = actor => actor.root.getDescendants().map(node => [node.name, ...node.position.asArray(), ...node.rotation.asArray(), ...node.scaling.asArray()]);

describe('isolated illustrated Piper 3D pilot', () => {
  it('requires explicit opt-in and leaves every other roster model unchanged', () => {
    const normal = createShelterCharacter(scene, { unitId: 'piper' });
    const pilot = createShelterCharacter(scene, { unitId: 'piper', characterStyle: 'illustrated-3d' });
    const other = createShelterCharacter(scene, { unitId: 'glory', characterStyle: 'illustrated-3d' });
    expect(normal.root.metadata.illustratedPilot).not.toBe(true);
    expect(pilot.model).toMatchObject({ unitId: 'piper', characterStyle: 'illustrated-3d' });
    expect(other.root.metadata.illustratedPilot).not.toBe(true);
    normal.dispose(); pilot.dispose(); other.dispose();
  });

  it('builds a tapered curved 3D head and longer full-body silhouette with finite UVs', () => {
    const actor = createIllustratedPiper(scene, { uid: 'volume' });
    expect(actor.meshes.length).toBeGreaterThan(10);
    expect(actor.meshes.length).toBeLessThan(65);
    for (const mesh of actor.meshes) {
      expect(mesh.getVerticesData('position').every(Number.isFinite)).toBe(true);
      expect(mesh.getVerticesData('normal').every(Number.isFinite)).toBe(true);
      expect(mesh.getVerticesData('uv').every(Number.isFinite)).toBe(true);
      expect(mesh.material.diffuseTexture).toBeNull();
      expect(mesh.material.disableLighting).toBe(true);
      mesh.computeWorldMatrix(true);
    }
    const whole = actor.root.getHierarchyBoundingVectors(true), head = actor.rig.head.getHierarchyBoundingVectors(true);
    const totalHeight = whole.max.y - whole.min.y;
    expect(totalHeight).toBeGreaterThan(2.2); expect(totalHeight).toBeLessThan(2.6);
    expect(whole.min.y).toBeGreaterThan(-0.02);
    expect((head.max.y - head.min.y) / totalHeight).toBeGreaterThan(0.27);
    expect((head.max.y - head.min.y) / totalHeight).toBeLessThan(0.35);
    const skull = actor.meshes.find(mesh => mesh.metadata.role === 'head-volume');
    const vertices = skull.getVerticesData('position'), depth = vertices.filter((_, i) => i % 3 === 2);
    expect(Math.max(...depth) - Math.min(...depth)).toBeGreaterThan(0.3);
    expect(new Set(depth.map(z => z.toFixed(3))).size).toBeGreaterThan(20);
    actor.dispose();
  });

  it('paints eyes, nose, brows and asymmetric smile as curved ink rather than raised facial masses', () => {
    const actor = createIllustratedPiper(scene);
    const ink = actor.meshes.filter(mesh => mesh.metadata.role === 'facial-ink');
    expect(ink.length).toBeGreaterThanOrEqual(2);
    expect(ink.every(mesh => mesh.parent === actor.rig.head && !mesh.renderOutline)).toBe(true);
    expect(ink.every(mesh => mesh.material.disableLighting && !mesh.material.diffuseTexture)).toBe(true);
    expect(actor.meshes.filter(mesh => mesh.parent === actor.rig.head && mesh.metadata.role === 'head-volume')).toHaveLength(1);
    expect(actor.meshes.some(mesh => mesh.metadata.role === 'cap')).toBe(true);
    expect(actor.meshes.some(mesh => mesh.metadata.role === 'hair')).toBe(true);
    actor.dispose();
  });

  it('seeks articulated poses deterministically without moving the caller-owned root', () => {
    const actor = createIllustratedPiper(scene, { uid: 'seek' });
    actor.root.position.set(4,0,-3); actor.root.rotation.y = 0.9;
    actor.animate({ time: 2.1, action: 'walk' }); const original = snapshot(actor);
    actor.animate({ time: 8, action: 'cast' }); actor.animate({ time: 10, action: 'death', alive: false });
    actor.animate({ time: 2.1, action: 'walk' }); expect(snapshot(actor)).toEqual(original);
    expect(actor.root.position.asArray()).toEqual([4,0,-3]); expect(actor.root.rotation.y).toBe(0.9);
    for (const joint of [...actor.rig.arms, ...actor.rig.elbows, ...actor.rig.legs]) expect(joint.scaling.asArray()).toEqual([1,1,1]);
    for (const action of ['idle','ready','move','windup','attack','casting','hit','stunned','dodge','death','revive']) {
      actor.animate({ time: 4.2, action, attackProgress: 0.6 });
      expect(snapshot(actor).every(parts => parts.slice(1).every(Number.isFinite))).toBe(true);
    }
    actor.dispose();
  });

  it('carries the pistol upright and aims it forward when attacking', () => {
    const actor = createIllustratedPiper(scene);
    const forward = () => Vector3.TransformNormal(new Vector3(0,0,1), actor.rig.weaponNode.computeWorldMatrix(true)).normalize();
    actor.animate({ time: 0, action: 'idle' }); expect(forward().y).toBeGreaterThan(0.99);
    actor.animate({ time: 0, action: 'attack' }); expect(forward().z).toBeGreaterThan(0.99); expect(Math.abs(forward().y)).toBeLessThan(0.01);
    actor.dispose();
  });

  it('shares only its own painted materials and disposes independent instances safely', () => {
    const first = createIllustratedPiper(scene, { uid: 'first' }), count = scene.materials.length;
    const second = createIllustratedPiper(scene, { uid: 'second' });
    expect(scene.materials).toHaveLength(count);
    first.setSelected(true); first.dispose();
    expect(second.meshes.every(mesh => !mesh.isDisposed())).toBe(true);
    expect(scene.materials).toHaveLength(count);
    second.dispose(); second.dispose();
    expect(scene.meshes).toHaveLength(0); expect(scene.materials).toHaveLength(0); expect(scene.transformNodes).toHaveLength(0);
  });
});
