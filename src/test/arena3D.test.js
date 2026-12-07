import { afterEach, describe, expect, it, vi } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { Vector3, Matrix } from '@babylonjs/core/Maths/math.vector.js';
import { PointerEventTypes } from '@babylonjs/core/Events/pointerEvents.js';
import { Ray } from '@babylonjs/core/Culling/ray.pure.js';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import { createArenaScene, getModelHeight } from '../threeD/createArenaScene.js';
import * as modelAssets from '../threeD/modelAssets.js';
import { createShelterCharacter } from '../threeD/characters.js';
import { HEX_RADIUS, hexToWorld, worldToHex, arenaCell, isSelectedActor, actorAnimation, canvasPickCoordinates } from '../threeD/hex3D.js';
import { WORLD_ATLAS_URL } from '../threeD/worldMaterials.js';
import { VAULT_WALL_URL } from '../threeD/vaultEnvironment.js';
import { SHELTER_MODEL_CATALOG } from '../threeD/modelCatalog.js';

const resources = [];
afterEach(() => { for (const resource of resources.splice(0).reverse()) resource.dispose(); });
const actor = (id = 'danse', overrides = {}) => ({ uid: `blue:${id}`, instanceId: id, id, side: 'blue', stars: 2, row: 4, col: 3, hp: 1000, maxHp: 1000, ap: 25, apMax: 100, alive: true, action: 'ready', ...overrides });
function arena() {
  const engine = new NullEngine({ renderWidth: 800, renderHeight: 600 });
  resources.push(engine);
  const result = createArenaScene(engine);
  resources.push(result);
  return result;
}

function interactiveArena(hardwareScaling = 1) {
  const engine = new NullEngine({ renderWidth: 1032, renderHeight: 523 });
  engine.setHardwareScalingLevel(hardwareScaling);
  resources.push(engine);
  const canvas = document.createElement('canvas');
  const rect = { left: 252.67, top: 106.33, width: 688, height: 348.67 };
  canvas.getBoundingClientRect = () => rect;
  const captured = new Set();
  canvas.setPointerCapture = vi.fn(id => captured.add(id));
  canvas.hasPointerCapture = id => captured.has(id);
  canvas.releasePointerCapture = vi.fn(id => captured.delete(id));
  const callbacks = { onUnitClick: vi.fn(), onUnitMove: vi.fn(), onCellClick: vi.fn() };
  const result = createArenaScene(engine, canvas, callbacks);
  resources.push(result);
  return { result, engine, canvas, rect, callbacks };
}

function pointer(result, type, mesh, overrides = {}) {
  const event = { button: 0, pointerId: 5, clientX: 500, clientY: 250, preventDefault() {}, ...overrides };
  result.scene.onPointerObservable.notifyObservers({ type, event, pickInfo: { pickedMesh: mesh } }, type);
}

describe('3D hex and animation adapters', () => {
  it('round-trips every global hex and preserves side-relative front/back rows', () => {
    for (let row = 0; row < 8; row++) for (let col = 0; col < 7; col++) {
      const point = hexToWorld(row, col);
      expect(worldToHex(point.x, point.z)).toEqual(arenaCell(row, col));
    }
    expect(arenaCell(3, 3)).toMatchObject({ side: 'red', row: 0 });
    expect(arenaCell(4, 3)).toMatchObject({ side: 'blue', row: 0 });
    expect(arenaCell(7, 3)).toMatchObject({ side: 'blue', row: 3 });
    expect(worldToHex(100, 100)).toBeNull();
    expect(worldToHex(NaN, 0)).toBeNull();
  });

  it('maps horizontal and diagonal hex neighbors to equal world spacing', () => {
    const source = hexToWorld(4, 3);
    for (const cell of [[4, 2], [4, 4], [3, 2], [3, 3], [5, 2], [5, 3]]) {
      const target = hexToWorld(...cell);
      expect(Math.hypot(source.x - target.x, source.z - target.z)).toBeCloseTo(Math.sqrt(3) * HEX_RADIUS);
    }
  });

  it('keeps selection identities and event animations seekable', () => {
    const unit = actor();
    expect(isSelectedActor(unit, { side: 'blue', id: 'danse' })).toBe(true);
    expect(isSelectedActor(unit, { side: 'red', id: 'danse' })).toBe(false);
    const events = [{ time: 1, type: 'attack', sourceUid: unit.uid }];
    expect(actorAnimation(unit, 1.15, events)).toBe('attack');
    expect(actorAnimation(unit, 0.5, events)).toBe('idle');
    expect(actorAnimation({ ...unit, action: 'casting' }, 1.15, events)).toBe('casting');
    expect(actorAnimation({ ...unit, alive: false, hp: 0 }, 1.15, events)).toBe('death');
  });

  it('converts client positions once when hardware scaling increases framebuffer resolution', () => {
    expect(canvasPickCoordinates({ left: 10, top: 20, width: 400, height: 300 }, 600, 450, 2 / 3, 210, 170)).toEqual({ x: 200, y: 150 });
  });
});

describe('Babylon arena resource and actor lifecycle', () => {
  it.each([[1000, 540], [688, 300], [650, 650]])('fits both campaign halves and standing clearance in a %s × %s viewport without a phase jump', (width, height) => {
    const engine = new NullEngine({ renderWidth: width, renderHeight: height }); resources.push(engine);
    const result = createArenaScene(engine); resources.push(result);
    result.update({ boardMode: 'campaign', units: [], allowedRows: { blue: [0, 3], red: [] }, pendingPlacement: { id: 'reserve' } }); result.render(0);
    expect(result.camera.alpha).toBe(Math.PI / 2);
    expect(result.camera.beta).toBe(1.03);
    expect(result.scene.meshes.filter(mesh => mesh.metadata?.kind === 'hex' && mesh.isEnabled())).toHaveLength(56);
    expect(result.scene.meshes.filter(mesh => mesh.metadata?.kind === 'hex' && mesh.isPickable)).toHaveLength(14);
    expect(result.scene.meshes.filter(mesh => mesh.metadata?.kind === 'hex').every(mesh => mesh.visibility === 1)).toBe(true);
    const viewport = result.camera.viewport.toGlobal(width, height);
    const project = point => Vector3.Project(point, Matrix.Identity(), result.scene.getTransformMatrix(), viewport);
    const assertInside = point => {
      const projected = project(point);
      expect(projected.x).toBeGreaterThan(0); expect(projected.x).toBeLessThan(width);
      expect(projected.y).toBeGreaterThan(0); expect(projected.y).toBeLessThan(height);
      return projected;
    };
    let minX = Infinity, maxX = -Infinity;
    for (let row = 0; row < 8; row++) for (let col = 0; col < 7; col++) {
      const center = hexToWorld(row, col);
      for (let corner = 0; corner < 6; corner++) {
        const angle = Math.PI / 6 + corner * Math.PI / 3;
        const projected = assertInside(new Vector3(center.x + Math.cos(angle) * HEX_RADIUS, .165, center.z + Math.sin(angle) * HEX_RADIUS));
        minX = Math.min(minX, projected.x); maxX = Math.max(maxX, projected.x);
      }
      assertInside(new Vector3(center.x, 2.6, center.z));
    }
    if (width / height < 2) expect((maxX - minX) / width).toBeGreaterThan(.64);
    const framing = [result.camera.alpha, result.camera.beta, ...result.camera.target.asArray(), result.camera.orthoTop, result.camera.orthoBottom, result.camera.orthoLeft, result.camera.orthoRight];
    result.update({ readOnly: true, allowedRows: null, pendingPlacement: null }); result.render(0);
    expect([result.camera.alpha, result.camera.beta, ...result.camera.target.asArray(), result.camera.orthoTop, result.camera.orthoBottom, result.camera.orthoLeft, result.camera.orthoRight]).toEqual(framing);
  });

  it('refits the campaign after orbiting without clipping a tall painted actor at a rear corner', () => {
    const engine = new NullEngine({ renderWidth: 1000, renderHeight: 540 }); resources.push(engine);
    const result = createArenaScene(engine); resources.push(result);
    const unit = actor('deathclaw', { side: 'red', uid: 'red:deathclaw', row: 0, col: 0, stars: 3 });
    result.update({ boardMode: 'campaign', borderless: false, units: [unit], readOnly: true }); result.render(0);
    result.camera.alpha = 1; result.camera.beta = .7; result.render(0);
    const viewport = result.camera.viewport.toGlobal(1000, 540);
    const entry = result.getActor(unit.uid);
    for (const mesh of [...entry.model.meshes, entry.health.root, entry.mana.root]) {
      mesh.computeWorldMatrix(true);
      for (const point of mesh.getBoundingInfo().boundingBox.vectorsWorld) {
        const projected = Vector3.Project(point, Matrix.Identity(), result.scene.getTransformMatrix(), viewport);
        expect(projected.x).toBeGreaterThan(0); expect(projected.x).toBeLessThan(1000);
        expect(projected.y).toBeGreaterThan(0); expect(projected.y).toBeLessThan(540);
      }
    }
    result.resetCamera();
    expect(result.camera.alpha).toBe(Math.PI / 2); expect(result.camera.beta).toBe(1.03);
  });

  it('fills wide campaign margins with batched service bays outside the playable deck and leaves other modes unchanged', () => {
    const engine = new NullEngine({ renderWidth: 912, renderHeight: 384 }); resources.push(engine);
    const result = createArenaScene(engine); resources.push(result);
    expect(result.scene.meshes.some(mesh => mesh.metadata?.campaignOnly)).toBe(false);
    result.update({ boardMode: 'campaign', borderless: false, units: [], allowedRows: { blue: [0, 3], red: [] } }); result.render(0);
    const additions = result.scene.meshes.filter(mesh => mesh.metadata?.campaignOnly);
    expect(additions.length).toBeGreaterThan(0); expect(additions.length).toBeLessThanOrEqual(8);
    expect(additions.every(mesh => !mesh.isPickable && mesh.isEnabled())).toBe(true);
    for (const mesh of additions) {
      const positions = mesh.getVerticesData('position');
      for (let index = 0; index < positions.length; index += 3) expect(Math.abs(positions[index])).toBeGreaterThanOrEqual(6.64);
    }
    // These rays sample the lateral areas that formerly showed only clearColor.
    for (const x of [5, 907]) for (const y of [58, 192, 326]) {
      const ray = result.scene.createPickingRay(x, y, Matrix.Identity(), result.camera);
      const pick = result.scene.pickWithRay(ray, mesh => mesh.metadata?.campaignOnly === true);
      expect(pick.hit, `service bay at ${x},${y}`).toBe(true);
    }
    result.update({ boardMode: 'full', allowedRows: null }); result.render(0);
    expect(additions.every(mesh => !mesh.isEnabled())).toBe(true);
    expect(result.camera.alpha).toBe(Math.PI / 2 + .22); expect(result.camera.beta).toBe(1);
    result.update({ boardMode: 'campaign' }); result.render(0);
    expect(result.scene.meshes.filter(mesh => mesh.metadata?.campaignOnly)).toEqual(additions);
  });

  it('defaults campaign to a borderless aligned room and restores the optional Vault frame without changing legal cells', () => {
    const result = arena();
    result.update({ boardMode: 'campaign', allowedRows: { blue: [0, 3], red: [] } }); result.render(0);
    const frame = result.scene.meshes.filter(mesh => mesh.metadata?.framePiece);
    const floor = result.scene.getMeshByName('campaign-borderless-room-floor');
    const cells = () => result.scene.meshes.filter(mesh => mesh.metadata?.kind === 'hex');
    expect(frame.length).toBeGreaterThan(0); expect(frame.every(mesh => !mesh.isEnabled())).toBe(true);
    expect(floor.isEnabled()).toBe(true); expect(floor.isPickable).toBe(false);
    expect(floor.material).toBe(result.scene.getMeshByName('hex-4-0').material);
    expect(floor.material.metadata.surface).toBe('concrete'); expect(floor.material.disableLighting).toBe(false);
    expect(floor.metadata.patches).toBe(750);
    expect(floor.getVerticesData('uv').every(value => value >= 0 && value <= 1)).toBe(true);
    const floorPositions = floor.getVerticesData('position');
    // The continuous room sits below the arena deck so the two surfaces never fight.
    for (let index = 1; index < floorPositions.length; index += 3) expect(floorPositions[index]).toBeCloseTo(.15);
    expect(result.camera.lowerAlphaLimit).toBe(Math.PI / 2); expect(result.camera.upperAlphaLimit).toBe(Math.PI / 2);
    expect(cells().filter(mesh => mesh.isEnabled())).toHaveLength(56);
    expect(cells().filter(mesh => mesh.isPickable)).toHaveLength(14);
    result.camera.inertialAlphaOffset = .3;
    result.render(.1); result.render(.1);
    expect(result.camera.alpha).toBe(Math.PI / 2);
    const framing = [...result.camera.target.asArray(), result.camera.orthoTop, result.camera.orthoBottom];
    result.update({ readOnly: true, allowedRows: null }); result.render(0);
    expect([...result.camera.target.asArray(), result.camera.orthoTop, result.camera.orthoBottom]).toEqual(framing);
    result.update({ borderless: false }); result.render(0);
    expect(frame.every(mesh => mesh.isEnabled())).toBe(true); expect(floor.isEnabled()).toBe(false);
    expect(result.camera.lowerAlphaLimit).toBe(.7); expect(result.camera.upperAlphaLimit).toBe(2.4);
    expect(result.camera.inertialAlphaOffset).toBe(0);
    result.camera.alpha = 1; result.render(0);
    expect(result.camera.alpha).toBe(1);
    result.update({ boardMode: 'full' }); result.render(0);
    expect(frame.every(mesh => mesh.isEnabled())).toBe(true); expect(floor.isEnabled()).toBe(false);
  });

  it('continues concrete across a short borderless viewport and reserves actual tall actor HUDs without zooming as units fall', () => {
    const engine = new NullEngine({ renderWidth: 912, renderHeight: 384 }); resources.push(engine);
    const result = createArenaScene(engine); resources.push(result);
    const unit = actor('deathclaw', { uid: 'red:deathclaw', side: 'red', stars: 3, row: 0, col: 0 });
    result.update({ boardMode: 'campaign', units: [unit], readOnly: true }); result.render(0);
    const viewport = result.camera.viewport.toGlobal(912, 384);
    const entry = result.getActor(unit.uid);
    for (const mesh of [...entry.model.meshes, entry.health.root, entry.mana.root]) {
      mesh.computeWorldMatrix(true);
      for (const point of mesh.getBoundingInfo().boundingBox.vectorsWorld) {
        const projected = Vector3.Project(point, Matrix.Identity(), result.scene.getTransformMatrix(), viewport);
        expect(projected.x).toBeGreaterThan(0); expect(projected.x).toBeLessThan(912);
        expect(projected.y).toBeGreaterThan(0); expect(projected.y).toBeLessThan(384);
      }
    }
    for (const x of [5, 907]) for (const y of [5, 192, 379]) {
      const ray = result.scene.createPickingRay(x, y, Matrix.Identity(), result.camera);
      const pick = result.scene.pickWithRay(ray, mesh => mesh.metadata?.borderlessFloor === true);
      expect(pick.hit, `continuous concrete at ${x},${y}`).toBe(true);
    }
    const framing = [result.camera.orthoTop, result.camera.orthoBottom, result.camera.orthoLeft, result.camera.orthoRight];
    result.update({ units: [{ ...unit, alive: false, hp: 0 }] }); result.render(.1);
    expect([result.camera.orthoTop, result.camera.orthoBottom, result.camera.orthoLeft, result.camera.orthoRight]).toEqual(framing);
    result.update({ units: [] }); result.render(0);
    expect([result.camera.orthoTop, result.camera.orthoBottom, result.camera.orthoLeft, result.camera.orthoRight]).toEqual(framing);
  });

  it('distinguishes the opponent floor and reveals only legal campaign targets while a unit is selected', () => {
    const result = arena();
    result.update({ boardMode: 'campaign', allowedRows: { blue: [0, 3], red: [] }, units: [actor()] }); result.render(0);
    const cells = result.scene.meshes.filter(mesh => mesh.metadata?.kind === 'hex');
    const seams = result.scene.getMeshByName('campaign-floor-seams');
    expect(seams.metadata).toMatchObject({ kind: 'campaign-grid', hexCount: 56 });
    expect(seams.isPickable).toBe(false); expect(seams.alpha).toBe(.22);
    expect(seams.useVertexAlpha).toBe(true); expect(seams.material.needAlphaBlending()).toBe(true);
    expect(cells.filter(mesh => mesh.metadata.side === 'red').every(mesh => mesh.material.name.startsWith('campaign-opponent-floor-'))).toBe(true);
    expect(cells.filter(mesh => mesh.metadata.side === 'blue').every(mesh => mesh.material.name.startsWith('training-floor-'))).toBe(true);
    expect(cells.filter(mesh => mesh.renderOutline)).toHaveLength(0);
    result.update({ selection: { side: 'blue', id: 'danse' } });
    expect(cells.filter(mesh => mesh.renderOutline)).toHaveLength(14);
    expect(cells.filter(mesh => mesh.renderOutline).every(mesh => mesh.metadata.side === 'blue' && [0, 3].includes(mesh.metadata.row))).toBe(true);
    result.update({ readOnly: true, allowedRows: null });
    expect(cells.filter(mesh => mesh.renderOutline)).toHaveLength(0);
    expect(seams.isEnabled()).toBe(true);
    result.update({ boardMode: 'full', selection: null });
    expect(seams.isEnabled()).toBe(false);
    expect(cells.every(mesh => mesh.material.name.startsWith('training-floor-'))).toBe(true);
  });

  it.each([1, 2 / 3, 2])('preserves legal campaign-cell picking in the full campaign view at hardware scale %s', scale => {
    const { result, engine, rect } = interactiveArena(scale);
    result.update({ boardMode: 'campaign', units: [], allowedRows: { blue: [0, 3], red: [] } }); result.render(0);
    const viewport = result.camera.viewport.toGlobal(engine.getRenderWidth(), engine.getRenderHeight());
    for (const row of [4, 7]) for (let col = 0; col < 7; col++) {
      const center = hexToWorld(row, col);
      const projected = Vector3.Project(new Vector3(center.x, .165, center.z), Matrix.Identity(), result.scene.getTransformMatrix(), viewport);
      expect(result.pickCellAt(rect.left + projected.x / viewport.width * rect.width, rect.top + projected.y / viewport.height * rect.height)).toMatchObject({ side: 'blue', row: row - 4, col });
    }
  });

  it.each([1, 2 / 3, 2])('ray-picks every legal campaign cell from its projected CSS position at hardware scale %s', scale => {
    const { result, engine, rect } = interactiveArena(scale);
    result.update({ units: [], allowedRows: { blue: [0, 3], red: [] }, pendingPlacement: { id: 'reserve', name: 'Cait' } });
    result.render(0);
    expect(result.camera.target.z).toBe(1.5);
    const projectedColumns = [];
    for (const localRow of [0, 3]) for (let col = 0; col < 7; col++) {
      const point = hexToWorld(4 + localRow, col);
      const projected = Vector3.Project(new Vector3(point.x, 0.165, point.z), Matrix.Identity(), result.scene.getTransformMatrix(), result.camera.viewport.toGlobal(engine.getRenderWidth(), engine.getRenderHeight()));
      const clientX = rect.left + projected.x / engine.getRenderWidth() * rect.width;
      const clientY = rect.top + projected.y / engine.getRenderHeight() * rect.height;
      expect(result.pickCellAt(clientX, clientY)).toMatchObject({ side: 'blue', row: localRow, col });
      if (localRow === 0) projectedColumns.push(clientX);
    }
    expect(projectedColumns[0]).toBeLessThan(projectedColumns[6]);
    expect(result.pickCellAt(rect.left - 1, rect.top)).toBeNull();
    expect(result.scene.meshes.filter(mesh => mesh.metadata?.kind === 'hex' && mesh.renderOutline)).toHaveLength(14);
    const labels = result.scene.getMeshByName('deployment-coordinates');
    expect(labels).toBeTruthy();
    const vertices = labels.getVerticesData('position');
    const viewport = result.camera.viewport.toGlobal(engine.getRenderWidth(), engine.getRenderHeight());
    const project = offset => Vector3.Project(Vector3.FromArray(vertices, offset), Matrix.Identity(), result.scene.getTransformMatrix(), viewport);
    // The first glyph is A: its apex must be above both feet on screen.
    expect(project(3).y).toBeLessThan(project(0).y);
    expect(project(3).y).toBeLessThan(project(6).y);
    result.update({ readOnly: true });
    expect(result.camera.target.z).toBe(0);
    expect(result.scene.getMeshByName('deployment-coordinates')).toBeNull();
    expect(result.scene.meshes.filter(mesh => mesh.metadata?.kind === 'hex' && mesh.isEnabled())).toHaveLength(56);
  });

  it('does not swallow the first intentional click after a drag that emitted no tap', () => {
    const { result, callbacks } = interactiveArena();
    result.update({ units: [actor()] }); result.render(0);
    const unitMesh = result.getActor('blue:danse').model.meshes[0];
    const targetMesh = result.scene.getMeshByName('hex-5-3');
    const pick = vi.spyOn(result.scene, 'pick').mockImplementation((_x, _y, predicate) => ({ hit: true, pickedMesh: predicate(unitMesh) ? unitMesh : targetMesh }));
    pointer(result, PointerEventTypes.POINTERDOWN, unitMesh);
    pointer(result, PointerEventTypes.POINTERMOVE, unitMesh, { clientX: 540 });
    pointer(result, PointerEventTypes.POINTERUP, unitMesh, { clientX: 540 });
    expect(callbacks.onUnitMove).toHaveBeenCalledOnce();
    pointer(result, PointerEventTypes.POINTERDOWN, unitMesh);
    pointer(result, PointerEventTypes.POINTERUP, unitMesh);
    pointer(result, PointerEventTypes.POINTERTAP, unitMesh);
    expect(callbacks.onUnitClick).toHaveBeenCalledOnce();
    pick.mockRestore();
  });

  it('cancels an off-canvas drop instead of using its last valid hover position', () => {
    const { result, callbacks, canvas, rect } = interactiveArena();
    result.update({ units: [actor()] }); result.render(0);
    const unit = result.getActor('blue:danse');
    const target = result.scene.getMeshByName('hex-5-3');
    const pick = vi.spyOn(result.scene, 'pick').mockImplementation((_x, _y, predicate) => ({ hit: true, pickedMesh: predicate(unit.model.meshes[0]) ? unit.model.meshes[0] : target }));
    pointer(result, PointerEventTypes.POINTERDOWN, unit.model.meshes[0]);
    pointer(result, PointerEventTypes.POINTERMOVE, unit.model.meshes[0], { clientX: 540 });
    expect(unit.dragPosition).toBeTruthy();
    pointer(result, PointerEventTypes.POINTERUP, unit.model.meshes[0], { clientX: rect.left + rect.width + 10 });
    expect(callbacks.onUnitMove).not.toHaveBeenCalled();
    expect(unit.dragPosition).toBeNull();
    expect(canvas.releasePointerCapture).toHaveBeenCalledWith(5);
    pick.mockRestore();
  });

  it('restores a dragged actor after pointer cancellation or a transition to read-only combat', () => {
    const { result, canvas, callbacks } = interactiveArena();
    result.update({ units: [actor()] }); result.render(0);
    const unit = result.getActor('blue:danse');
    const target = result.scene.getMeshByName('hex-5-3');
    const pick = vi.spyOn(result.scene, 'pick').mockImplementation((_x, _y, predicate) => ({ hit: true, pickedMesh: predicate(unit.model.meshes[0]) ? unit.model.meshes[0] : target }));
    pointer(result, PointerEventTypes.POINTERDOWN, unit.model.meshes[0]);
    pointer(result, PointerEventTypes.POINTERMOVE, unit.model.meshes[0], { clientX: 540 });
    const cancel = new Event('pointercancel'); Object.defineProperty(cancel, 'pointerId', { value: 5 }); canvas.dispatchEvent(cancel);
    expect(unit.dragPosition).toBeNull();
    expect(unit.model.root.position.asArray()).toEqual(unit.position.asArray());
    pointer(result, PointerEventTypes.POINTERDOWN, unit.model.meshes[0]);
    pointer(result, PointerEventTypes.POINTERMOVE, unit.model.meshes[0], { clientX: 540 });
    result.update({ readOnly: true });
    expect(unit.dragPosition).toBeNull();
    expect(callbacks.onUnitMove).not.toHaveBeenCalled();
    pick.mockRestore();
  });

  it('batches the textured Vault room while leaving the wall illustration and control colors intact', () => {
    const result = arena();
    result.update({ units: [actor()] }); result.render(0);
    const world = result.scene.meshes.filter(mesh => mesh.material?.metadata?.atlasUrl === WORLD_ATLAS_URL);
    expect(new Set(world.map(mesh => mesh.material.metadata.surface))).toEqual(new Set(['concrete', 'paintedmetal', 'steel', 'rubber', 'wood']));
    expect(world.every(mesh => mesh.material.diffuseTexture?.metadata?.atlasUrl === WORLD_ATLAS_URL)).toBe(true);
    expect(result.getActor('blue:danse').health.fill.material.diffuseTexture).toBeNull();
    expect(result.getActor('blue:danse').ring.material.diffuseTexture).toBeNull();
    const wall = result.scene.getMeshByName('vault-illustrated-wall');
    expect(wall.metadata.artUrl).toBe(VAULT_WALL_URL);
    expect(wall.material.emissiveTexture.url).toBe(VAULT_WALL_URL);
    expect(wall.receiveShadows).toBe(false);
    expect(wall.isPickable).toBe(false);
    expect(result.scene.meshes.flatMap(mesh => mesh.metadata?.features || [])).toContain('vault-rear-lintel');
    expect(result.scene.meshes.filter(mesh => mesh.name.startsWith('environment-static-')).length).toBeLessThan(25);
  });

  it('uses an isolated character factory without replacing it with a roster GLB and disposes its meshes', () => {
    const engine = new NullEngine(); resources.push(engine);
    const imports = vi.spyOn(modelAssets, 'createModelCharacter');
    let custom;
    const modelFactory = vi.fn((scene, unit) => {
      custom = createShelterCharacter(scene, { unitId: 'piper', uid: unit.uid });
      return custom;
    });
    try {
      const result = createArenaScene(engine, null, { modelFactory }); resources.push(result);
      result.update({ units: [actor('piper')] }); result.render(0);
      expect(modelFactory).toHaveBeenCalledOnce();
      expect(modelFactory.mock.calls[0][1].id).toBe('piper');
      expect(result.getActor('blue:piper').model).toBe(custom);
      expect(imports).not.toHaveBeenCalled();
      result.dispose();
      expect(custom.root.isDisposed()).toBe(true);
    } finally { imports.mockRestore(); }
  });

  it('keeps the normal character path when an optional factory declines a unit', () => {
    const engine = new NullEngine(); resources.push(engine);
    const result = createArenaScene(engine, null, { modelFactory: () => null }); resources.push(result);
    result.update({ units: [actor('piper')] }); result.render(0);
    expect(result.getActor('blue:piper').model.root.metadata.unitId).toBe('piper');
    expect(result.getActor('blue:piper').model.source).toBe('illustrated-cutout');
    expect(result.getActor('blue:piper').model.root.metadata.characterStyle).toBe('painted');
  });

  it('creates a real 56-hex scene and articulated actors with world HUDs', () => {
    const result = arena();
    result.update({ units: [actor()], time: 0 });
    result.render(0);
    expect(result.scene.meshes.filter(mesh => mesh.metadata?.kind === 'hex')).toHaveLength(56);
    const entry = result.getActor('blue:danse');
    expect(entry.model.meshes.length).toBeGreaterThan(1);
    expect(entry.model.source).toBe('illustrated-cutout');
    expect(entry.model.root.position.asArray()).toEqual(Object.values(hexToWorld(4, 3)));
    expect(entry.health.fill.scaling.x).toBe(1);
    expect(entry.mana.fill.scaling.x).toBe(0.25);
    expect(result.actorCount).toBe(1);
  });

  it('frames the entire rear-wall illustration and all playable caps in the default full-room view', () => {
    const result = arena(); result.render(0);
    const viewport = result.camera.viewport.toGlobal(result.scene.getEngine().getRenderWidth(), result.scene.getEngine().getRenderHeight());
    const project = point => Vector3.Project(point, Matrix.Identity(), result.scene.getTransformMatrix(), viewport);
    const wall = result.scene.getMeshByName('vault-illustrated-wall');
    for (const point of wall.getBoundingInfo().boundingBox.vectorsWorld) {
      const projected = project(point);
      expect(projected.x).toBeGreaterThanOrEqual(0); expect(projected.x).toBeLessThanOrEqual(viewport.width);
      expect(projected.y).toBeGreaterThanOrEqual(0); expect(projected.y).toBeLessThanOrEqual(viewport.height);
    }
    for (let row = 0; row < 8; row++) for (let col = 0; col < 7; col++) {
      const projected = project(Vector3.FromArray(Object.values(hexToWorld(row, col))));
      expect(projected.x).toBeGreaterThan(0); expect(projected.x).toBeLessThan(viewport.width);
      expect(projected.y).toBeGreaterThan(0); expect(projected.y).toBeLessThan(viewport.height);
    }
  });

  it('keeps the Vault number and every blue deployment cap inside the short campaign viewport', () => {
    const engine = new NullEngine({ renderWidth: 688, renderHeight: 300 });
    resources.push(engine);
    const result = createArenaScene(engine); resources.push(result);
    result.update({ allowedRows: { blue: [0, 3], red: [] } }); result.render(0);
    expect(result.camera.target.asArray()).toEqual([0, 2.5, 1.5]);
    expect(result.camera.orthoTop).toBe(5.6);
    const viewport = result.camera.viewport.toGlobal(688, 300);
    const inFrame = point => {
      const projected = Vector3.Project(point, Matrix.Identity(), result.scene.getTransformMatrix(), viewport);
      expect(projected.x).toBeGreaterThan(0); expect(projected.x).toBeLessThan(688);
      expect(projected.y).toBeGreaterThan(0); expect(projected.y).toBeLessThan(300);
    };
    // Bounds of the central 38 on the rear-wall illustration, plus its door center.
    for (const x of [-.55, .55]) for (const y of [2.4, 3.7]) inFrame(new Vector3(x, y, -6.39));
    inFrame(new Vector3(0, 3, -6.39));
    for (let row = 4; row < 8; row++) for (let col = 0; col < 7; col++) {
      const cell = hexToWorld(row, col);
      for (let corner = 0; corner < 6; corner++) {
        const angle = Math.PI / 6 + corner * Math.PI / 3;
        inFrame(new Vector3(cell.x + Math.cos(angle) * HEX_RADIUS, .165, cell.z + Math.sin(angle) * HEX_RADIUS));
      }
    }
  });

  it('updates selection and removes character meshes when a unit leaves the scene', () => {
    const result = arena();
    result.update({ units: [actor()], selection: { side: 'blue', id: 'danse' } });
    const entry = result.getActor('blue:danse');
    expect(entry.ring.material.name).toBe('selected-ring');
    const modelRoot = entry.model.root;
    result.update({ units: [] });
    expect(modelRoot.isDisposed()).toBe(true);
    expect(result.actorCount).toBe(0);
  });

  it('keeps the rounded selection ring inside its own hex without enlarging the character', () => {
    const result = arena();
    result.update({ units: [actor()], selection: { side: 'blue', id: 'danse' } }); result.render(0);
    const selected = result.getActor('blue:danse');
    const modelScale = selected.model.root.scaling.x;
    selected.ring.computeWorldMatrix(true);
    const ringWidth = selected.ring.getBoundingInfo().boundingBox.extendSizeWorld.x * 2;
    expect(ringWidth).toBeGreaterThan(1);
    expect(ringWidth).toBeLessThan(Math.sqrt(3) * HEX_RADIUS);
    expect(selected.ring.isPickable).toBe(false);
    result.update({ selection: null });
    expect(selected.ring.scaling.x).toBe(1);
    expect(selected.model.root.scaling.x).toBe(modelScale);
  });

  it('ray-picks real hex geometry and mutes illegal campaign deployment rows', () => {
    const result = arena();
    result.update({ units: [], allowedRows: { blue: [0, 3], red: [] } });
    result.render(0);
    const point = hexToWorld(4, 3);
    const pick = result.scene.pickWithRay(new Ray(new Vector3(point.x, 10, point.z), Vector3.Down()), mesh => mesh.metadata?.kind === 'hex' && mesh.isPickable);
    expect(pick.pickedMesh.metadata).toMatchObject({ side: 'blue', row: 0, col: 3 });
    expect(result.scene.meshes.filter(mesh => mesh.metadata?.kind === 'hex' && mesh.isPickable)).toHaveLength(14);
  });

  it('renders unknown creep identities through explicit model aliases or a safe fallback', () => {
    const result = arena();
    const creep = actor('creep-art-1', { modelId: 'dogmeat' });
    expect(() => { result.update({ units: [creep, actor('boss-add', { col: 4 })] }); result.render(0); }).not.toThrow();
    expect(result.getActor(creep.uid).unit.id).toBe('creep-art-1');
    expect(result.getActor(creep.uid).model.model.unitId).toBe('dogmeat');
    expect(result.getActor(creep.uid).model.source).toBe('illustrated-cutout');
    expect(result.actorCount).toBe(2);
  });

  it('resets a backwards seek immediately rather than inheriting a movement transition', () => {
    const result = arena();
    result.update({ units: [actor()], readOnly: true, time: 2 });
    result.render(0);
    result.update({ units: [actor('danse', { row: 3 })], readOnly: true, time: 2.25 });
    result.render(0.05);
    result.update({ units: [actor()], readOnly: true, time: 0 });
    result.render(0);
    const point = hexToWorld(4, 3);
    expect(result.getActor('blue:danse').model.root.position.z).toBe(point.z);
  });

  it('focuses a practice half-board and clamps zoom before resetting the camera', () => {
    const result = arena();
    result.update({ units: [], boardMode: 'blue' });
    expect(result.camera.target.z).toBe(1.5);
    expect(result.scene.meshes.filter(mesh => mesh.metadata?.kind === 'hex' && mesh.isEnabled())).toHaveLength(28);
    const initialTop = result.camera.orthoTop;
    result.zoom(0.8);
    expect(result.camera.orthoTop).toBeLessThan(initialTop);
    result.resetCamera();
    expect(result.camera.orthoTop).toBe(initialTop);
  });

  it('inspects a unit only on request and restores the complete battlefield on reset', () => {
    const result = arena();
    const selection = { side: 'blue', id: 'danse' };
    result.update({ units: [actor()], selection });
    const fieldTop = result.camera.orthoTop;
    expect(fieldTop).toBeGreaterThan(5);
    expect(result.focusUnit(selection)).toBe(true);
    expect(result.camera.orthoTop).toBeLessThan(fieldTop);
    const selected = result.getActor('blue:danse');
    expect(result.camera.target.x).toBe(selected.position.x);
    expect(result.camera.target.z).toBe(selected.position.z);
    expect(result.camera.target.y).toBeCloseTo(selected.position.y + selected.modelHeight * 0.5);
    expect(result.focusUnit('not-a-unit')).toBe(false);
    result.resetCamera();
    expect(result.camera.orthoTop).toBe(fieldTop);
    expect(result.camera.target.asArray()).toEqual([0, 1.75, 0]);
    expect(result.camera.beta).toBe(1);
  });

  it('measures taller geometry for inspection framing and positions HUDs above its hat', () => {
    const result = arena();
    result.update({ units: [actor()] });
    const selected = result.getActor('blue:danse');
    const originalHeight = getModelHeight(selected.model);
    const hat = CreateBox('tall-test-hat', { width: 0.5, height: 1.5, depth: 0.5 }, result.scene);
    hat.parent = selected.model.root;
    hat.position.y = originalHeight + 0.65;
    selected.model.meshes.push(hat);
    const height = result.getModelHeight('blue:danse');
    expect(height).toBeGreaterThan(originalHeight + 1);
    expect(result.focusUnit('blue:danse')).toBe(true);
    result.render(0);
    expect(selected.hud.position.y).toBeGreaterThan(selected.position.y + height);
    expect(result.camera.orthoTop).toBeGreaterThanOrEqual(height * 0.95);
    result.update({ units: [] });
    expect(result.camera.target.asArray()).toEqual([0, 1.75, 0]);
  });

  it('reanchors HUDs above changed posed headwear without needing a focus or height query', () => {
    const result = arena(); result.update({ units: [actor()] }); result.render(0);
    const selected = result.getActor('blue:danse');
    const hat = CreateBox('animated-test-hat', { width: .7, height: .6, depth: .6 }, result.scene);
    hat.parent = selected.model.root; hat.position.y = 3.6;
    selected.model.meshes.push(hat);
    result.render(.1);
    hat.computeWorldMatrix(true);
    const highest = hat.getBoundingInfo().boundingBox.maximumWorld.y;
    expect(selected.hud.position.y).toBeCloseTo(highest + .28);
    hat.position.y = 4.2;
    result.render(.1); hat.computeWorldMatrix(true);
    expect(selected.hud.position.y).toBeCloseTo(hat.getBoundingInfo().boundingBox.maximumWorld.y + .28);
  });

  it('clears every roster head and hat at three stars while keeping bars above animated silhouettes', () => {
    const result = arena();
    const roster = Object.keys(SHELTER_MODEL_CATALOG).map((id, index) => actor(id, { row: Math.floor(index / 7), col: index % 7, stars: 3 }));
    for (const action of ['ready', 'casting', 'stunned', 'windup', 'dodge']) {
      result.update({ units: roster.map(unit => ({ ...unit, action })) }); result.render(.08);
      for (const unit of roster) {
        const entry = result.getActor(unit.uid);
        const top = Math.max(...entry.model.meshes.map(mesh => mesh.getBoundingInfo().boundingBox.maximumWorld.y));
        expect(entry.hud.position.y, `${unit.id} ${action} HUD`).toBeCloseTo(top + .28, 4);
        if (action !== 'ready' || entry.model.model.kind !== 'human') continue;
        const headMeshes = entry.model.rig.head.getChildMeshes();
        const left = Math.min(...headMeshes.map(mesh => mesh.getBoundingInfo().boundingBox.minimumWorld.x));
        const right = Math.max(...headMeshes.map(mesh => mesh.getBoundingInfo().boundingBox.maximumWorld.x));
        // Adjacent ready units must retain a visible gap even at the largest star scale.
        expect(right - left, `${unit.id} headwear width`).toBeLessThan(Math.sqrt(3) * HEX_RADIUS - .02);
      }
    }
  });

  it('disposes scene resources exactly once and ignores later updates/renders', () => {
    const result = arena();
    result.update({ units: [actor()] });
    const root = result.getActor('blue:danse').model.root;
    result.dispose(); result.dispose();
    expect(result.disposed).toBe(true);
    expect(result.scene.isDisposed).toBe(true);
    expect(root.isDisposed()).toBe(true);
    expect(() => { result.update({ units: [actor()] }); result.render(); }).not.toThrow();
  });

  it('keeps approved painted characters instead of requesting an optional GLB replacement', () => {
    const load = vi.spyOn(modelAssets, 'createModelCharacter');
    try {
      const result = arena();
      result.update({ units: [actor()] });
      expect(result.getActor('blue:danse').model.source).toBe('illustrated-cutout');
      expect(load).not.toHaveBeenCalled();
      result.update({ units: [] });
      expect(result.actorCount).toBe(0);
    } finally { load.mockRestore(); }
  });

  it('suppresses melee bullets while retaining an impact pulse', () => {
    const result = arena();
    const source = actor();
    const target = actor('strong', { uid: 'red:strong', side: 'red', row: 3 });
    result.update({ units: [source, target], time: 1, readOnly: true, events: [{ time: 1, type: 'physical', sourceUid: source.uid, targetUid: target.uid, projectile: false }] });
    expect(result.scene.meshes.filter(mesh => mesh.name.startsWith('projectile-'))).toHaveLength(0);
    expect(result.scene.meshes.some(mesh => mesh.name.startsWith('fx-'))).toBe(true);
    result.update({ time: 2, events: [] });
    expect(result.actorCount).toBe(2);
    expect(result.scene.meshes.some(mesh => mesh.name.startsWith('fx-'))).toBe(false);
  });
});
