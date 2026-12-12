import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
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

/** Flat painted orbit strokes. Shared floor-space UVs keep the crossings seamless. */
function atomicInlay(scene) {
  const positions = [], indices = [], normals = [], uvs = [];
  function stroke(radius, minor, width, tilt, start = 0, end = 2 * Math.PI) {
    const steps = Math.ceil((end - start) * 10);
    for (let i = 0; i <= steps; i++) {
      const angle = start + (end - start) * i / steps;
      const vertex = positions.length / 3;
      for (const inset of [width, 0]) {
        const a = (radius - inset) * Math.cos(angle), b = (minor - inset) * Math.sin(angle);
        const x = a * Math.cos(tilt) - b * Math.sin(tilt);
        const z = a * Math.sin(tilt) + b * Math.cos(tilt);
        positions.push(x, .168, z);
        normals.push(0, 1, 0);
        uvs.push(.5 + x / 5, .5 + z / 5);
      }
      if (i < steps) indices.push(vertex, vertex + 1, vertex + 3, vertex, vertex + 3, vertex + 2);
    }
  }
  for (let i = 0; i < 3; i++) stroke(1.39, .56, .1, i * Math.PI / 3);
  for (let i = 0; i < 4; i++) stroke(1.76, 1.76, .085, i * Math.PI / 2, .09, Math.PI / 2 - .09);
  stroke(.26, .26, .26, 0);
  const mesh = new Mesh('campaign-atomic-inlay', scene);
  const data = new VertexData();
  Object.assign(data, { positions, indices, normals, uvs });
  data.applyToMesh(mesh);
  return mesh;
}

/** Rectangular Vault floor and reserves only; game state and actors stay with the caller. */
export function createCampaignDeck(scene, { material: suppliedMaterial, benchCount = 9 } = {}) {
  const root = new TransformNode('campaign-deck', scene);
  const lease = suppliedMaterial ? null : acquireWorldMaterials(scene);
  const material = suppliedMaterial || ((_name, color, { surface = 'paintedmetal' } = {}) => lease.material(color, surface));
  const mats = {
    floor: material('campaign-deck-concrete', '#a29d86', { surface: 'concrete' }),
    steel: material('campaign-bench-steel', '#728d89', { surface: 'steel' }),
    blue: material('campaign-deck-blue', '#316281', { surface: 'paintedmetal' }),
    gold: material('campaign-deck-gold', '#daa939', { surface: 'paintedmetal' }),
    ink: material('campaign-deck-ink', '#203e4e', { surface: 'paintedmetal' }),
    pad: material('campaign-bench-inset', '#759e9a', { surface: 'paintedmetal' }),
    hover: material('campaign-bench-hover', '#c9be82', { surface: 'paintedmetal' }),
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
    // Paint sits between the tile caps (.165) and the legal-cell outlines (.173).
    box('campaign-battle-ledge', 0, .075, 0, 12.2, .16, 11.68, mats.blue);
    tileArea('campaign-battle-floor', -5.88, 5.88, -5.6, 5.6, mats.floor);
    add(atomicInlay(scene), mats.steel);
    for (const sign of [-1, 1]) {
      plane('campaign-battle-side-enamel', sign * 5.99, 0, .22, 11.68, mats.blue, .164);
      plane('campaign-battle-side-gold', sign * 5.92, 0, .08, 11.32, mats.gold, .166);
      plane('campaign-battle-end-enamel', 0, sign * 5.72, 11.76, .24, mats.blue, .164);
      plane('campaign-battle-end-gold', 0, sign * 5.64, 11.76, .08, mats.gold, .166);
      // Recessed service covers lead into the pump housings in the side bays.
      plane('campaign-rail-gasket', sign * 6.41, 0, .62, 11.68, mats.ink, .161);
      for (let strip = -3; strip <= 3; strip++) {
        const z = strip * 1.64;
        plane('campaign-rail-cover', sign * 6.41, z, .43, 1.5, mats.blue, .164);
        plane('campaign-rail-catch', sign * 6.41, z, .2, .7, strip % 3 ? mats.ink : mats.gold, .166);
      }
    }
    // A contiguous front ledge, in the same perspective and at the same floor Y.
    box('campaign-reserve-ledge', 0, .075, 6.82, bench.width, .16, 1.96, mats.blue);
    tileArea('campaign-reserve-floor', bench.minX + .12, bench.maxX - .12, 5.84, 7.68, mats.blue);
    plane('campaign-reserve-front-enamel', 0, 7.74, bench.width, .12, mats.blue, .164);
    plane('campaign-reserve-front-gold', 0, 7.685, bench.width - .18, .035, mats.gold, .166);
    for (const sign of [-1, 1]) plane('campaign-reserve-end-gold', sign * (bench.maxX - .08), 6.82, .035, 1.85, mats.gold, .166);
    for (let index = 0; index < state.benchCount; index++) {
      const position = campaignBenchSlotPosition(index, state.benchCount);
      plane('campaign-reserve-slot-rim', position.x, position.z, PAD_WIDTH + .1, PAD_DEPTH + .19, mats.ink, .165);
      plane('campaign-reserve-slot-bevel', position.x, position.z - .76, PAD_WIDTH, .13, mats.steel, .166);
      plane('campaign-reserve-slot-tab', position.x, position.z + .79, .33, .08, mats.gold, .167);
      const pad = CreatePlane(`campaign-bench-slot-${index}`, { width: PAD_WIDTH, height: PAD_DEPTH }, scene);
      // The same inset shading stays on the pad when it changes highlight color.
      pad.setVerticesData('color', [.64,.75,.82,1, .64,.75,.82,1, 1,1,1,1, 1,1,1,1]);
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
