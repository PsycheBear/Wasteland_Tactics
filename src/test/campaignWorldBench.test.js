import { afterEach, describe, expect, it, vi } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { Vector3, Matrix } from '@babylonjs/core/Maths/math.vector.js';
import { PointerEventTypes } from '@babylonjs/core/Events/pointerEvents.js';
import { createArenaScene } from '../threeD/createArenaScene.js';
import { campaignSceneUnits } from '../threeD/adapters.js';
import { campaignBenchSlotPosition, campaignBenchBounds } from '../threeD/campaignDeck.js';
import { HEX_RADIUS, hexToWorld } from '../threeD/hex3D.js';
import { UNIT_DATABASE } from '../data/units.js';

const resources = [];
afterEach(() => resources.splice(0).reverse().forEach(resource => resource.dispose()));
const companion = (id, uid, extra = {}) => ({ ...UNIT_DATABASE[id], id, uid, stars: 1, items: [], ...extra });
const slots = (index, unit, count = 9) => Array.from({ length: count }, (_, i) => i === index ? unit : null);
function arena(width = 912, height = 440, hardwareScaling = 1) {
  const engine = new NullEngine({ renderWidth: width, renderHeight: height });
  engine.setHardwareScalingLevel(hardwareScaling); resources.push(engine);
  const canvas = document.createElement('canvas');
  const rect = { left: 71.5, top: 43.25, width: width / 1.5, height: height / 1.5 };
  canvas.getBoundingClientRect = () => rect;
  const captured = new Set();
  canvas.setPointerCapture = vi.fn(id => captured.add(id));
  canvas.hasPointerCapture = id => captured.has(id);
  canvas.releasePointerCapture = vi.fn(id => captured.delete(id));
  const callbacks = { onUnitClick: vi.fn(), onUnitMove: vi.fn(), onCellClick: vi.fn(), onBenchLayout: vi.fn() };
  const result = createArenaScene(engine, canvas, callbacks); resources.push(result);
  const project = point => Vector3.Project(point, Matrix.Identity(), result.scene.getTransformMatrix(), result.camera.viewport.toGlobal(width, height));
  const client = point => { const p = project(point); return { clientX: rect.left + p.x / width * rect.width, clientY: rect.top + p.y / height * rect.height }; };
  return { result, engine, canvas, rect, callbacks, project, client };
}
function update(result, state, extra = {}) {
  const phase = state.phase || 'prep';
  const units = campaignSceneUnits({ ...state, phase });
  result.update({ boardMode: 'campaign', units, benchCount: state.bench?.length || 9, readOnly: phase !== 'prep', live: phase === 'combat',
    allowedRows: phase === 'prep' ? { blue: [0, 3], red: [] } : null, time: state.time || 0, events: state.events || [], ...extra });
  result.render(0);
  return units;
}
function pointer(result, type, coordinates) {
  const event = { button: 0, pointerId: 7, preventDefault() {}, ...coordinates };
  result.scene.onPointerObservable.notifyObservers({ type, event, pickInfo: null }, type);
}

describe('Campaign reserves inside the Babylon arena', () => {
  it('preserves actor and mesh identity when the same companion deploys and returns to a reserve slot', () => {
    const { result } = arena();
    const unit = companion('nick', 'nick-instance-17', { stars: 2, items: ['gauss_rifle'], currentHp: 1 });
    update(result, { bench: slots(2, unit) }, { selection: { side: 'blue', id: unit.uid } });
    const entry = result.getActor(unit.uid), model = entry.model, meshes = [...model.meshes];
    const reserveScale = model.root.scaling.clone();
    expect(entry.unit).toMatchObject({ uid: unit.uid, zone: 'bench', benchIndex: 2, localIndex: 2, items: ['gauss_rifle'] });
    expect(entry.position.asArray()).toEqual(Object.values(campaignBenchSlotPosition(2)));
    expect(entry.hud.isEnabled()).toBe(false); expect(entry.ring.isEnabled()).toBe(false);
    const board = Array(14).fill(null); board[8] = unit;
    update(result, { board, bench: Array(9).fill(null) });
    expect(result.getActor(unit.uid)).toBe(entry); expect(entry.model).toBe(model);
    expect(entry.model.meshes).toEqual(meshes); expect(meshes.every(mesh => !mesh.isDisposed())).toBe(true);
    expect(entry.unit).toMatchObject({ uid: unit.uid, zone: 'board', row: 4, col: 1, localIndex: 8, stars: 2 });
    expect(entry.position.asArray()).toEqual(Object.values(hexToWorld(4, 1)));
    expect(model.root.scaling.x).toBeGreaterThan(reserveScale.x);
    expect(entry.hud.isEnabled()).toBe(true); expect(entry.ring.isEnabled()).toBe(true);
    update(result, { bench: slots(6, unit) });
    expect(result.actorCount).toBe(1); expect(result.getActor(unit.uid)).toBe(entry);
    expect(entry.position.asArray()).toEqual(Object.values(campaignBenchSlotPosition(6)));
    expect(model.root.scaling.asArray()).toEqual(reserveScale.asArray());
    expect(result.scene.getMeshByName('campaign-bench-slot-6').metadata.selected).toBe(true);
  });

  it('keeps a reserve idle at full health when a deployed copy of the same character attacks and dies', () => {
    const { result } = arena();
    const reserve = companion('nick', 'reserve-nick', { stars: 3, currentHp: 1, mana: 90 });
    const fighter = companion('nick', 'deployed-nick', { position: 0, currentHp: 0 });
    const enemy = companion('cait', 'enemy-cait', { position: 7, currentHp: 100 });
    const events = [
      { type: 'attack', time: 1, sourceUid: fighter.uid, targetUid: enemy.uid },
      { type: 'death', time: 1.05, sourceUid: enemy.uid, targetUid: fighter.uid, killerWeaponType: 'melee' },
    ];
    update(result, { bench: slots(4, reserve), combatUnits: [fighter], combatEnemies: [enemy], phase: 'combat', time: 1.1, events });
    const entry = result.getActor(reserve.uid), animate = vi.spyOn(entry.model, 'animate');
    result.render(.1);
    expect(animate.mock.lastCall[0]).toMatchObject({ action: 'idle', alive: true, targetUid: null, deathAge: null, hitAge: null });
    expect(entry.unit.hp).toBe(entry.unit.maxHp); expect(entry.unit.ap).toBe(0);
    expect(entry.health.fill.scaling.x).toBe(1); expect(entry.hud.isEnabled()).toBe(false);
    expect(entry.ring.isEnabled()).toBe(false); expect(entry.model.root.rotation.y).toBe(0);
    expect(entry.model.rig.presentation).toMatchObject({ dead: false, opacity: 1 });
    expect(result.getActor(fighter.uid).model.rig.presentation.dead).toBe(true);
    update(result, { bench: slots(4, reserve), combatUnits: [fighter], combatEnemies: [enemy], phase: 'combat', time: 3, events: [] });
    expect(result.getActor(reserve.uid)).toBe(entry); expect(entry.position.asArray()).toEqual(Object.values(campaignBenchSlotPosition(4)));
    expect(entry.model.rig.presentation).toMatchObject({ dead: false, opacity: 1 });
    expect(reserve.currentHp).toBe(1); expect(reserve.mana).toBe(90);
  });

  it.each([[912, 384], [650, 650], [1440, 700]])('fits twelve reserve pads, their painted actors and all battle caps in a %s × %s viewport', (width, height) => {
    const { result, rect, project, callbacks } = arena(width, height);
    const bench = Array(12).fill(null);
    bench[0] = companion('deathclaw', 'left-reserve', { stars: 3 });
    bench[11] = companion('danse', 'right-reserve', { stars: 3 });
    update(result, { bench });
    const assertInside = point => {
      const p = project(point);
      expect(p.x).toBeGreaterThan(0); expect(p.x).toBeLessThan(width);
      expect(p.y).toBeGreaterThan(0); expect(p.y).toBeLessThan(height);
    };
    const bounds = campaignBenchBounds(12);
    for (const x of [bounds.minX, bounds.maxX]) for (const z of [bounds.minZ, bounds.maxZ]) assertInside(new Vector3(x, .16, z));
    expect(result.scene.meshes.filter(mesh => mesh.metadata?.kind === 'bench')).toHaveLength(12);
    for (let row = 0; row < 8; row++) for (let col = 0; col < 7; col++) {
      const center = hexToWorld(row, col);
      for (let corner = 0; corner < 6; corner++) {
        const angle = Math.PI / 6 + corner * Math.PI / 3;
        assertInside(new Vector3(center.x + Math.cos(angle) * HEX_RADIUS, .165, center.z + Math.sin(angle) * HEX_RADIUS));
      }
    }
    for (const uid of ['left-reserve', 'right-reserve']) for (const mesh of result.getActor(uid).model.meshes) {
      mesh.computeWorldMatrix(true);
      mesh.getBoundingInfo().boundingBox.vectorsWorld.forEach(assertInside);
    }
    const layout = result.getBenchLayout();
    expect(layout).toHaveLength(12); expect(callbacks.onBenchLayout.mock.lastCall[0]).toEqual(layout);
    for (const slot of layout) {
      expect(slot.x).toBeGreaterThanOrEqual(0); expect(slot.y).toBeGreaterThanOrEqual(0);
      expect(slot.x + slot.width).toBeLessThanOrEqual(rect.width); expect(slot.y + slot.height).toBeLessThanOrEqual(rect.height);
    }
    expect(layout[0].x).toBeLessThan(layout[11].x);
  });

  it.each([1, 2 / 3, 2])('drags a real deployed companion into a world reserve pad at hardware scale %s', hardwareScaling => {
    const { result, callbacks, client, canvas } = arena(1032, 600, hardwareScaling);
    const unit = companion('danse', 'dragged-board-unit');
    const board = Array(14).fill(null); board[7] = unit;
    update(result, { board, bench: slots(8, companion('nick', 'already-reserved')) });
    const entry = result.getActor(unit.uid);
    const source = client(entry.position.add(new Vector3(0, entry.standingHeight * .5, 0)));
    const position = campaignBenchSlotPosition(1);
    const target = client(new Vector3(position.x, .168, position.z));
    expect(result.pickBenchAt(target.clientX, target.clientY)).toMatchObject({ zone: 'bench', index: 1 });
    pointer(result, PointerEventTypes.POINTERDOWN, source);
    pointer(result, PointerEventTypes.POINTERMOVE, target);
    expect(entry.dragPosition?.asArray()).toEqual(Object.values(position));
    pointer(result, PointerEventTypes.POINTERUP, target);
    expect(callbacks.onUnitMove).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ uid: unit.uid, zone: 'board', localIndex: 7 }), { zone: 'bench', side: 'blue', index: 1 });
    expect(entry.dragPosition).toBeNull(); expect(canvas.releasePointerCapture).toHaveBeenCalledWith(7);
    expect(result.getActor(unit.uid)).toBe(entry);
    // The scene requests the move; it never mutates the authoritative board itself.
    expect(board[7]).toBe(unit);
  });
});
