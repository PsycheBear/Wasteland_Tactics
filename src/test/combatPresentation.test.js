import { afterEach, describe, expect, it, vi } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { Scene } from '@babylonjs/core/scene.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { createCombatEffect, combatEffectKind, shouldRenderCombatEffect } from '../threeD/combatEffects.js';
import { createArenaScene } from '../threeD/createArenaScene.js';

const resources = [];
afterEach(() => { for (const resource of resources.splice(0).reverse()) resource.dispose(); });
const unit = (id, side = 'blue', extra = {}) => ({ id, uid: `${side}:${id}`, side, stars: 1, row: side === 'blue' ? 4 : 3, col: 3,
  hp: 100, maxHp: 100, alive: true, attackMode: 'ranged', attackSpeed: 1, ...extra });
function effectScene() {
  const engine = new NullEngine(), scene = new Scene(engine); resources.push(engine, scene);
  const materials = new Map();
  const material = (key) => { if (!materials.has(key)) materials.set(key, new StandardMaterial(key, scene)); return materials.get(key); };
  const source = { unit: unit('piper'), position: new Vector3(2, .16, 3), standingHeight: 2.6,
    model: { getMuzzleWorldPosition: () => new Vector3(1.6, 1.5, 2.7) } };
  const target = { unit: unit('strong', 'red'), position: new Vector3(-1, .16, -2), standingHeight: 2.6 };
  return { scene, source, target, material };
}

describe('weapon effects and pose clock', () => {
  it('anchors a ranged shot at the posed muzzle and samples its tracer deterministically', () => {
    const context = effectScene();
    const event = { time: 1, type: 'physical', cause: 'attack', sourceUid: 'blue:piper', targetUid: 'red:strong', projectile: true };
    const fx = createCombatEffect(context.scene, { ...context, key: 'shot', event });
    expect(fx.kind).toBe('ballistic'); expect(fx.from.asArray()).toEqual([1.6, 1.5, 2.7]);
    expect(fx.meshes.map(mesh => mesh.metadata.role)).toEqual(['muzzle', 'tracer', 'impact']);
    fx.update(.07); const sample = fx.meshes.map(mesh => [...mesh.position.asArray(), ...mesh.scaling.asArray(), mesh.visibility]);
    fx.update(.4); fx.update(.07);
    expect(fx.meshes.map(mesh => [...mesh.position.asArray(), ...mesh.scaling.asArray(), mesh.visibility])).toEqual(sample);
    expect(fx.meshes.every(mesh => !mesh.isPickable)).toBe(true);
    fx.dispose(); expect(context.scene.meshes).toHaveLength(0);
  });

  it('shows a melee slash without a muzzle or tracer and keeps dust at the defeated hex', () => {
    const context = effectScene(); context.source.unit = unit('cait', 'blue', { attackMode: 'melee' });
    const fx = createCombatEffect(context.scene, { ...context, key: 'swing', event: { type: 'physical', cause: 'attack', projectile: false } });
    expect(fx.kind).toBe('melee'); expect(fx.meshes.some(mesh => mesh.metadata.role === 'slash')).toBe(true);
    expect(fx.meshes.some(mesh => ['tracer', 'muzzle'].includes(mesh.metadata.role))).toBe(false); fx.dispose();
    const death = createCombatEffect(context.scene, { ...context, key: 'fall', event: { type: 'death' } });
    death.update(.25);
    for (const mesh of death.meshes.filter(mesh => mesh.metadata.role === 'dust')) {
      expect(mesh.position.y).toBeLessThan(.5);
      expect(Vector3.Distance(mesh.position, context.target.position)).toBeLessThan(.7);
    }
    death.update(1); expect(death.meshes.every(mesh => !mesh.isEnabled())).toBe(true);
  });

  it('uses effective range and coalesces lab attack/damage visuals', () => {
    expect(combatEffectKind({ type: 'attack' }, { id: 'hancock', attackMode: 'ranged', weaponType: 'ballistic' })).toBe('ballistic');
    expect(combatEffectKind({ type: 'attack' }, { id: 'hancock', attackMode: 'melee', weaponType: 'ballistic' })).toBe('melee');
    const attack = { time: 1, type: 'attack', sourceUid: 'a', targetUid: 'b' };
    expect(shouldRenderCombatEffect(attack, [attack])).toBe(true);
    expect(shouldRenderCombatEffect({ ...attack, type: 'physical' }, [attack])).toBe(false);
    expect(shouldRenderCombatEffect({ ...attack, time: 1.1, type: 'magic' }, [attack])).toBe(true);
    expect(combatEffectKind({ type: 'magic' }, { id: 'piper', attackMode: 'ranged' })).toBe('impact');
  });

  it('feeds event-relative recoil and continuous death ages, freezes on pause, and resets on revive', () => {
    const engine = new NullEngine({ renderWidth: 800, renderHeight: 600 }); resources.push(engine);
    const arena = createArenaScene(engine); resources.push(arena);
    const source = unit('piper'), target = unit('cait', 'red', { attackMode: 'melee' });
    const events = [{ time: 1, type: 'physical', cause: 'attack', sourceUid: source.uid, targetUid: target.uid, projectile: true }];
    arena.update({ units: [source, target], time: 1, events, live: true, readOnly: true });
    const animate = vi.spyOn(arena.getActor(source.uid).model, 'animate'); arena.render(.05);
    expect(animate.mock.lastCall[0]).toMatchObject({ action: 'attack', weaponKind: 'pistol' });
    expect(animate.mock.lastCall[0].attackAge).toBeCloseTo(.05);
    const dead = { ...target, hp: 0, alive: false, action: 'death' };
    arena.update({ units: [source, dead], time: 1.1, events: [...events, { time: 1.1, type: 'death', sourceUid: source.uid, targetUid: target.uid }] });
    const dying = vi.spyOn(arena.getActor(target.uid).model, 'animate');
    for (let i = 0; i < 7; i++) arena.render(.1);
    const age = dying.mock.lastCall[0].deathAge; expect(age).toBeGreaterThan(.6);
    arena.update({ paused: true }); for (let i = 0; i < 5; i++) arena.render(.1);
    expect(dying.mock.lastCall[0].deathAge).toBeCloseTo(age);
    // A revive and second defeat can both occur between two rendered snapshots.
    arena.update({ paused: false, time: 1.8, events: [{ time: 1.7, type: 'revive', targetUid: target.uid },
      { time: 1.8, type: 'death', sourceUid: source.uid, targetUid: target.uid }] }); arena.render(0);
    expect(dying.mock.lastCall[0].deathAge).toBeCloseTo(0);
    arena.update({ paused: false, units: [source, target], time: 2, events: [] }); arena.render(.1);
    expect(arena.getActor(target.uid).deathMotionStarted).toBeNull();
    expect(arena.getActor(target.uid).model.meshes.every(mesh => mesh.visibility === 1)).toBe(true);
  });
});
