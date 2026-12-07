import { afterEach, describe, expect, it, vi } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { Scene } from '@babylonjs/core/scene.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { Ray } from '@babylonjs/core/Culling/ray.pure.js';
import '@babylonjs/core/Culling/ray.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { createCampaignDeck, campaignBenchSlotPosition, campaignBenchBounds, CAMPAIGN_BATTLE_BOUNDS, CAMPAIGN_BENCH_PITCH } from '../threeD/campaignDeck.js';
import { hexToWorld, HEX_RADIUS } from '../threeD/hex3D.js';
import { WORLD_ATLAS_URL } from '../threeD/worldMaterials.js';

const resources = [];
afterEach(() => resources.splice(0).reverse().forEach(resource => resource.dispose()));
function deck(options) {
  const engine = new NullEngine(); resources.push(engine);
  const scene = new Scene(engine); resources.push(scene);
  const result = createCampaignDeck(scene, options); resources.push(result);
  return { scene, ...result, controller: result };
}

describe('Campaign rectangular floor and reserve deck', () => {
  it.each([9, 11, 12])('lays out %s rectangular reserve pads at fixed pitch, with every slot inside its platform', count => {
    const { benchSlots, deckMeshes, bounds, scene } = deck({ benchCount: count });
    expect(benchSlots).toHaveLength(count);
    expect(deckMeshes).toHaveLength(5);
    expect(scene.meshes).toHaveLength(count + 5);
    expect(benchSlots.every(mesh => mesh.metadata.kind === 'bench' && mesh.isPickable)).toBe(true);
    expect(deckMeshes.every(mesh => !mesh.isPickable)).toBe(true);
    const centers = benchSlots.map((mesh, index) => {
      const position = campaignBenchSlotPosition(index, count);
      expect(mesh.metadata).toMatchObject({ index, position });
      expect(mesh.position.x).toBe(position.x); expect(mesh.position.z).toBe(position.z);
      expect(mesh.getTotalVertices()).toBe(4);
      mesh.computeWorldMatrix(true);
      const box = mesh.getBoundingInfo().boundingBox;
      expect(box.minimumWorld.x).toBeGreaterThan(bounds.bench.minX);
      expect(box.maximumWorld.x).toBeLessThan(bounds.bench.maxX);
      expect(box.minimumWorld.z).toBeGreaterThan(5.6);
      expect(box.maximumWorld.z).toBeLessThan(bounds.bench.maxZ);
      const ray = new Ray(new Vector3(position.x, 5, position.z), new Vector3(0, -1, 0), 6);
      expect(scene.pickWithRay(ray, candidate => candidate.metadata?.kind === 'bench').pickedMesh).toBe(mesh);
      return position.x;
    });
    expect(centers[0]).toBeGreaterThan(centers.at(-1));
    expect(centers[0] + centers.at(-1)).toBeCloseTo(0);
    for (let index = 1; index < count; index++) expect(centers[index - 1] - centers[index]).toBeCloseTo(CAMPAIGN_BENCH_PITCH);
    if (count > 9) expect(bounds.width).toBeGreaterThan(campaignBenchBounds(9).width);
  });

  it('contains all 56 battle caps inside the inset and keeps trim below character feet', () => {
    const { deckMeshes } = deck();
    for (let row = 0; row < 8; row++) for (let col = 0; col < 7; col++) {
      const center = hexToWorld(row, col);
      for (let corner = 0; corner < 6; corner++) {
        const angle = Math.PI / 6 + corner * Math.PI / 3;
        const x = center.x + Math.cos(angle) * HEX_RADIUS, z = center.z + Math.sin(angle) * HEX_RADIUS;
        expect(x).toBeGreaterThan(CAMPAIGN_BATTLE_BOUNDS.minX); expect(x).toBeLessThan(CAMPAIGN_BATTLE_BOUNDS.maxX);
        expect(z).toBeGreaterThan(CAMPAIGN_BATTLE_BOUNDS.minZ); expect(z).toBeLessThan(CAMPAIGN_BATTLE_BOUNDS.maxZ);
      }
    }
    for (const mesh of deckMeshes) {
      mesh.computeWorldMatrix(true);
      expect(mesh.getBoundingInfo().boundingBox.maximumWorld.y).toBeLessThan(.17);
    }
  });

  it('reuses approved world atlas surfaces with safe UVs and upward floor normals', () => {
    const { deckMeshes, benchSlots } = deck();
    expect(new Set(deckMeshes.map(mesh => mesh.material.metadata.surface))).toEqual(new Set(['concrete', 'steel', 'paintedmetal']));
    for (const mesh of [...deckMeshes, ...benchSlots]) {
      expect(mesh.material.metadata.atlasUrl).toBe(WORLD_ATLAS_URL);
      expect(mesh.getVerticesData('uv').every(value => value >= 0 && value <= 1)).toBe(true);
    }
    const pad = benchSlots[0]; pad.computeWorldMatrix(true);
    expect(Vector3.TransformNormal(Vector3.FromArray(pad.getVerticesData('normal')), pad.getWorldMatrix()).y).toBeGreaterThan(.99);
  });

  it('highlights selected and hovered rectangles without rebuilding or changing phase authority', () => {
    const { controller, benchSlots, deckMeshes } = deck();
    const pad = benchSlots[0], untouched = benchSlots[2].material, batches = [...deckMeshes];
    controller.setState({ selectedIndex: 0, hoverIndex: 1, phase: 'combat' });
    expect(benchSlots[0]).toBe(pad); expect(deckMeshes).toEqual(batches);
    expect(benchSlots[0].metadata).toMatchObject({ selected: true, hovered: false, phase: 'combat' });
    expect(benchSlots[1].metadata).toMatchObject({ selected: false, hovered: true, phase: 'combat' });
    expect(benchSlots[0].material).not.toBe(untouched); expect(benchSlots[1].material).not.toBe(untouched);
    expect(benchSlots.every(mesh => mesh.isPickable)).toBe(true);
    controller.setState({ selectedIndex: null, hoverIndex: null });
    expect(benchSlots.every(mesh => mesh.material === untouched)).toBe(true);
  });

  it('expands capacity without losing array references, slot metadata or camera bounds', () => {
    const { controller, benchSlots, deckMeshes } = deck();
    const oldPads = [...benchSlots], oldBatches = [...deckMeshes], width = controller.bounds.width;
    controller.setState({ benchCount: 12, selectedIndex: 11 });
    expect(controller.benchSlots).toBe(benchSlots); expect(controller.deckMeshes).toBe(deckMeshes);
    expect(benchSlots).toHaveLength(12); expect(deckMeshes).toHaveLength(5);
    expect(oldPads.concat(oldBatches).every(mesh => mesh.isDisposed())).toBe(true);
    expect(controller.bounds.width).toBeGreaterThan(width);
    expect(controller.bounds.bench).toEqual(campaignBenchBounds(12));
    expect(benchSlots[11].metadata).toMatchObject({ kind: 'bench', index: 11, selected: true });
    expect(campaignBenchSlotPosition(-1)).toBeNull(); expect(campaignBenchSlotPosition(9)).toBeNull();
  });

  it('disposes geometry once while leaving caller-owned shared materials available', () => {
    const engine = new NullEngine(); resources.push(engine);
    const scene = new Scene(engine); resources.push(scene);
    const shared = new StandardMaterial('caller-shared', scene), disposeMaterial = vi.spyOn(shared, 'dispose');
    const controller = createCampaignDeck(scene, { material: () => shared }); resources.push(controller);
    const meshes = [...controller.deckMeshes, ...controller.benchSlots];
    controller.dispose(); controller.dispose(); controller.setState({ benchCount: 12 });
    expect(meshes.every(mesh => mesh.isDisposed())).toBe(true);
    expect(controller.root.isDisposed()).toBe(true); expect(controller.benchSlots).toHaveLength(0);
    expect(disposeMaterial).not.toHaveBeenCalled();
  });
});
