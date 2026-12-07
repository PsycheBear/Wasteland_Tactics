import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder.js';
import { ARENA_FLOOR_Y } from './hex3D.js';
import { acquireWorldMaterials } from './worldMaterials.js';

export const CAMPAIGN_BENCH_PITCH = 1.3;
export const CAMPAIGN_BENCH_Z = 6.8;
export const CAMPAIGN_DECK_FLOOR_Y = .163;
export const CAMPAIGN_BATTLE_BOUNDS = Object.freeze({ minX: -5.88, maxX: 5.88, minZ: -5.6, maxZ: 5.6 });
const PAD_WIDTH = 1.16, PAD_DEPTH = 1.48;
const capacity = count => Number.isFinite(count) ? Math.max(9, Math.floor(count)) : 9;

/** Match A..G: the +Z camera sees world +X on the left. Never compress extra slots. */
export function campaignBenchSlotPosition(index, count = 9) {
  const slots = capacity(count);
  if (!Number.isInteger(index) || index < 0 || index >= slots) return null;
  return { x: ((slots - 1) / 2 - index) * CAMPAIGN_BENCH_PITCH, y: ARENA_FLOOR_Y, z: CAMPAIGN_BENCH_Z };
}

/** Platform bounds include the margin around pads, suitable for camera fitting. */
export function campaignBenchBounds(count = 9) {
  const slots = capacity(count);
  const halfWidth = Math.max(6.1, (slots - 1) * CAMPAIGN_BENCH_PITCH / 2 + PAD_WIDTH / 2 + .26);
  return { minX: -halfWidth, maxX: halfWidth, minY: -.005, maxY: .176, minZ: 5.84, maxZ: 7.8, width: halfWidth * 2, depth: 1.96, count: slots };
}

/** Rectangular Vault floor and reserves only; game state and actors stay with the caller. */
export function createCampaignDeck(scene, { material: suppliedMaterial, benchCount = 9 } = {}) {
  const root = new TransformNode('campaign-deck', scene);
  const lease = suppliedMaterial ? null : acquireWorldMaterials(scene);
  const material = suppliedMaterial || ((_name, color, { surface = 'paintedmetal' } = {}) => lease.material(color, surface));
  const mats = {
    floor: material('campaign-deck-concrete', '#d7d8c1', { surface: 'concrete' }),
    steel: material('campaign-bench-steel', '#c6cbb8', { surface: 'steel' }),
    blue: material('campaign-deck-blue', '#34799d', { surface: 'paintedmetal' }),
    gold: material('campaign-deck-gold', '#dfb752', { surface: 'paintedmetal' }),
    ink: material('campaign-deck-ink', '#33555c', { surface: 'paintedmetal' }),
    pad: material('campaign-bench-inset', '#6d9991', { surface: 'paintedmetal' }),
    hover: material('campaign-bench-hover', '#e8d397', { surface: 'paintedmetal' }),
  };
  // Stable array identities allow the caller's picker to retain references.
  const benchSlots = [], deckMeshes = [];
  let state = { benchCount: capacity(benchCount), selectedIndex: null, hoverIndex: null, phase: 'prep' };
  let disposed = false, bounds;

  const rebuild = () => {
    for (const mesh of [...deckMeshes, ...benchSlots]) mesh.dispose();
    deckMeshes.length = benchSlots.length = 0;
    const bench = campaignBenchBounds(state.benchCount);
    bounds = { minX: bench.minX, maxX: bench.maxX, minY: -.005, maxY: .176, minZ: -5.84, maxZ: bench.maxZ,
      width: bench.width, depth: bench.maxZ + 5.84, battle: { ...CAMPAIGN_BATTLE_BOUNDS }, bench };
    const pieces = [];
    const add = (mesh, mat) => { mesh.material = mat; mesh.isPickable = false; mesh.receiveShadows = true; pieces.push(mesh); return mesh; };
    const plane = (name, x, z, width, depth, mat, y = CAMPAIGN_DECK_FLOOR_Y) => {
      const mesh = CreatePlane(name, { width, height: depth }, scene);
      mesh.rotation.x = Math.PI / 2; mesh.position.set(x, y, z); return add(mesh, mat);
    };
    const box = (name, x, y, z, width, height, depth, mat) => {
      const mesh = CreateBox(name, { width, height, depth }, scene);
      mesh.position.set(x, y, z); return add(mesh, mat);
    };
    const tileArea = (name, minX, maxX, minZ, maxZ, mat) => {
      // Per-patch UVs remain 0..1 so the existing atlas cell never bleeds.
      for (let x = minX; x < maxX - .001; x += 1.5) for (let z = minZ; z < maxZ - .001; z += 1.5) {
        const width = Math.min(1.5, maxX - x), depth = Math.min(1.5, maxZ - z);
        plane(name, x + width / 2, z + depth / 2, width, depth, mat);
      }
    };
    // A shallow ledge, not a raised wall: all trim stays beneath actor feet/caps.
    box('campaign-battle-ledge', 0, .075, 0, 12.2, .16, 11.68, mats.blue);
    tileArea('campaign-battle-floor', -5.88, 5.88, -5.6, 5.6, mats.floor);
    for (const sign of [-1, 1]) {
      plane('campaign-battle-side-enamel', sign * 5.99, 0, .22, 11.68, mats.blue, .164);
      plane('campaign-battle-side-gold', sign * 5.91, 0, .035, 11.32, mats.gold, .166);
      plane('campaign-battle-end-enamel', 0, sign * 5.72, 11.76, .24, mats.blue, .164);
      plane('campaign-battle-end-gold', 0, sign * 5.635, 11.76, .035, mats.gold, .166);
    }
    // A contiguous front ledge, in the same perspective and at the same floor Y.
    box('campaign-reserve-ledge', 0, .075, 6.82, bench.width, .16, 1.96, mats.blue);
    tileArea('campaign-reserve-floor', bench.minX + .12, bench.maxX - .12, 5.84, 7.68, mats.steel);
    plane('campaign-reserve-front-enamel', 0, 7.74, bench.width, .12, mats.blue, .164);
    plane('campaign-reserve-front-gold', 0, 7.685, bench.width - .18, .035, mats.gold, .166);
    for (const sign of [-1, 1]) plane('campaign-reserve-end-gold', sign * (bench.maxX - .08), 6.82, .035, 1.85, mats.gold, .166);
    for (let index = 0; index < state.benchCount; index++) {
      const position = campaignBenchSlotPosition(index, state.benchCount);
      plane('campaign-reserve-slot-rim', position.x, position.z, PAD_WIDTH + .075, PAD_DEPTH + .075, mats.ink, .165);
      const pad = CreatePlane(`campaign-bench-slot-${index}`, { width: PAD_WIDTH, height: PAD_DEPTH }, scene);
      pad.rotation.x = Math.PI / 2; pad.position.set(position.x, .168, position.z);
      pad.material = mats.pad; pad.isPickable = true; pad.receiveShadows = true; pad.parent = root;
      pad.metadata = { kind: 'bench', index, position: { ...position }, phase: state.phase };
      pad.freezeWorldMatrix(); benchSlots.push(pad);
    }
    const groups = new Map();
    for (const mesh of pieces) {
      if (!groups.has(mesh.material)) groups.set(mesh.material, []);
      groups.get(mesh.material).push(mesh);
    }
    for (const group of groups.values()) {
      const features = [...new Set(group.map(mesh => mesh.name))];
      const merged = group.length === 1 ? group[0] : Mesh.MergeMeshes(group, true, true);
      merged.name = `campaign-deck-batch-${deckMeshes.length}`;
      merged.metadata = { kind: 'campaign-deck', features };
      merged.isPickable = false; merged.receiveShadows = true; merged.parent = root;
      merged.freezeWorldMatrix(); deckMeshes.push(merged);
    }
  };
  const applyState = () => {
    for (const pad of benchSlots) {
      const selected = pad.metadata.index === state.selectedIndex, hover = pad.metadata.index === state.hoverIndex;
      pad.material = selected ? mats.gold : hover ? mats.hover : mats.pad;
      pad.metadata.selected = selected; pad.metadata.hovered = hover; pad.metadata.phase = state.phase;
    }
  };
  const setState = (incoming = {}) => {
    if (disposed) return;
    const nextCount = Object.hasOwn(incoming, 'benchCount') ? capacity(incoming.benchCount) : state.benchCount;
    const changed = nextCount !== state.benchCount;
    state = { ...state, ...incoming, benchCount: nextCount };
    if (changed) rebuild();
    applyState();
  };
  rebuild(); applyState();
  return { root, benchSlots, deckMeshes, setState, get bounds() { return bounds; },
    dispose() {
      if (disposed) return;
      disposed = true; root.dispose(false, false);
      benchSlots.length = deckMeshes.length = 0; lease?.release();
    },
  };
}
