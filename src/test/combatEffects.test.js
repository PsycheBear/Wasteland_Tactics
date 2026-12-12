import { afterEach, describe, expect, it } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { Scene } from '@babylonjs/core/scene.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { createCombatEffect } from '../threeD/combatEffects.js';

let engine;
afterEach(() => engine?.dispose());
function arena() {
  engine = new NullEngine();
  const scene = new Scene(engine);
  const camera = new ArcRotateCamera('camera', Math.PI / 2, 1.03, 20, Vector3.Zero(), scene);
  const ink = new StandardMaterial('ink', scene);
  const muzzle = new Vector3(.2, 1.48, 2.3);
  const source = { unit: { id: 'piper', attackMode: 'ranged' }, position: new Vector3(1, .16, 2),
    model: { getMuzzleWorldPosition: () => muzzle } };
  const target = { position: new Vector3(-1.2, .16, -2), standingHeight: 2.4 };
  const create = (fields = {}, events = []) => createCombatEffect(scene, {
    source, target, material: () => ink, key: 'test', events,
    event: { time: 1, type: 'attack', sourceUid: 'A', targetUid: 'B', ...fields },
  });
  return { scene, camera, source, target, muzzle, create };
}

const part = (fx, role) => fx.meshes.find(mesh => mesh.metadata.role === role);
const sample = fx => fx.meshes.map(mesh => [
  ...mesh.position.asArray(), ...mesh.rotation.asArray(), ...mesh.scaling.asArray(), mesh.visibility, mesh.isEnabled(),
]);

describe('combat effect choreography', () => {
  it('keeps both ends of an energy beam on the moving actors through an orbit', () => {
    const { camera, target, muzzle, create } = arena();
    const fx = create({ weaponType: 'energy' });
    const beam = part(fx, 'tracer');
    for (const alpha of [.82, Math.PI / 2, 2.21]) {
      camera.alpha = alpha;
      const view = camera.getViewMatrix(true);
      muzzle.x -= .2; target.position.z += .44;
      fx.update(.05);
      const world = beam.computeWorldMatrix(true);
      const end = x => Vector3.TransformCoordinates(new Vector3(x, 0, 0), world);
      const project = p => Vector3.TransformCoordinates(p, view);
      expect(fx.from.asArray()).toEqual(muzzle.asArray());
      expect(fx.to.z).toBeCloseTo(target.position.z);
      for (const [p, anchor] of [[end(-.5), muzzle], [end(.5), fx.to], [part(fx, 'impact').position, fx.to]]) {
        expect(project(p).x).toBeCloseTo(project(anchor).x, 4);
        expect(project(p).y).toBeCloseTo(project(anchor).y, 4);
      }
    }
  });

  it('omits the impact only for the exact attacker, target and instant of a dodge', () => {
    const { create } = arena();
    const dodge = { type: 'dodge', sourceUid: 'A', targetUid: 'B', time: 1 };
    const miss = create({}, [dodge]);
    const other = create({ sourceUid: 'C' }, [dodge]);
    expect(miss.meshes.map(mesh => mesh.metadata.role)).toEqual(['muzzle', 'tracer']);
    expect(Vector3.Distance(miss.to, other.to)).toBeGreaterThan(.5);
    expect(part(other, 'impact')).toBeDefined();
    expect(part(create({ time: 1.1 }, [dodge]), 'impact')).toBeDefined();
    expect(part(create({ targetUid: 'D' }, [dodge]), 'impact')).toBeDefined();
    expect(create({ attackMode: 'melee' }, [dodge]).meshes.map(mesh => mesh.metadata.role)).toEqual(['slash']);
  });

  it('keeps voice waves and radiation distinct from medical shots and standard energy beams', () => {
    const { source, create } = arena();
    const trace = id => {
      source.unit = { id };
      const fx = create();
      fx.update(.06);
      return part(fx, 'tracer');
    };
    const wave = trace('magnolia'), medical = trace('curie');
    expect(wave.geometry).not.toBe(medical.geometry);
    expect(wave.scaling.x).toEqual(wave.scaling.y);
    expect(trace('virgil').getVerticesData('color')).not.toEqual(trace('danse').getVerticesData('color'));
  });

  it('mirrors melee follow-through and distinguishes bites, claws, light and heavy swings', () => {
    const { create, target } = arena();
    const slashes = ['bite', 'claws', 'knife', 'bat'].map(weaponKind => {
      const fx = create({ weaponKind, attackMode: 'melee' });
      fx.update(.04);
      return fx;
    });
    expect(new Set(slashes.map(fx => part(fx, 'slash').geometry)).size).toBe(4);
    const sweep = slashes[3], blade = part(sweep, 'slash'), start = blade.rotation.z;
    sweep.update(.22);
    expect(Math.sign(blade.rotation.z)).toBe(-Math.sign(start));
    target.position.x = 3;
    sweep.update(.04);
    expect(blade.rotation.z).toBeCloseTo(-start);
  });

  it('shares inked geometry while keeping repeated flashes and critical contacts independent', () => {
    const { create, scene } = arena();
    const auto = create({ weaponKind: 'minigun' }), critical = create({ isCrit: true });
    const flash = part(auto, 'muzzle');
    expect(flash.geometry).toBe(part(critical, 'muzzle').geometry);
    expect(flash.getVerticesData('color').length).toBe(4 * flash.getTotalVertices());
    auto.update(.08);
    expect(flash.visibility).toBe(0);
    for (const t of [.091, .181]) {
      auto.update(t);
      expect(flash.visibility).toBeGreaterThan(.95);
    }
    critical.update(.1);
    expect(part(critical, 'impact').scaling.x).toBeGreaterThan(part(auto, 'impact').scaling.x);
    auto.dispose();
    expect(flash.isDisposed()).toBe(true);
    expect(part(critical, 'muzzle').geometry.isDisposed()).toBe(false);
    critical.dispose();
    expect(scene.geometries).toHaveLength(0);
  });

  it('reconstructs the falling dust and distinct rising emblems after pause, expiry and rewind', () => {
    const { create } = arena();
    const special = ['ability', 'heal', 'revive'].map(type => create({ type }));
    expect(new Set(special.map(fx => part(fx, 'emblem').geometry)).size).toBe(3);
    const death = create({ type: 'death' });
    death.update(.21);
    expect(death.meshes.every(mesh => mesh.visibility === 0)).toBe(true);
    for (const fx of [...special, death]) {
      fx.update(.4);
      const frame = sample(fx);
      expect(fx.meshes.every(mesh => mesh.visibility > 0)).toBe(true);
      fx.update(.4);
      expect(sample(fx)).toEqual(frame);
      fx.update(1);
      expect(fx.meshes.every(mesh => !mesh.isEnabled())).toBe(true);
      fx.update(.4);
      expect(sample(fx)).toEqual(frame);
    }
  });
});
