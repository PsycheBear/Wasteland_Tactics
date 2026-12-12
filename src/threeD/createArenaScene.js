import { Scene } from '@babylonjs/core/scene.js';
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera.js';
import { Camera } from '@babylonjs/core/Cameras/camera.js';
import { Vector3, Matrix } from '@babylonjs/core/Maths/math.vector.js';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color.js';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight.js';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight.js';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator.js';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder.js';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder.js';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder.js';
import { CreateLineSystem } from '@babylonjs/core/Meshes/Builders/linesBuilder.js';
import { PointerEventTypes } from '@babylonjs/core/Events/pointerEvents.js';
import '@babylonjs/core/Culling/ray.js';
import { createTacticianMotion } from './tacticianMotion.js';
import { campaignDestinations } from './campaignMovement.js';
import { drawCombatReadouts } from './combatReadouts.js';
import { createEncounterCharacter } from './illustratedRoster.js';
import { cutoutAttackProfile } from './illustratedMotion.js';
import { createShelterCharacter } from './characters.js';
import { SHELTER_MODEL_CATALOG } from './modelCatalog.js';
import { createModelCharacter } from './modelAssets.js';
import { acquireWorldMaterials } from './worldMaterials.js';
import { buildVaultEnvironment, buildServiceChannels, shadeServiceFloor } from './vaultEnvironment.js';
import { HEX_RADIUS, hexToWorld, arenaCell, isSelectedActor, actorKey, actorCombatPresentation, actorWeaponProfile, canvasPickCoordinates } from './hex3D.js';
import { COMBAT_EFFECT_SECONDS, createCombatEffect, shouldRenderCombatEffect } from './combatEffects.js';
import { createCampaignDeck, campaignBenchSlotPosition, campaignBenchBounds } from './campaignDeck.js';

const vector = value => new Vector3(value.x, value.y, value.z);
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const COORDINATE_GLYPHS = {
  A: [[[-.45,-.5],[0,.5],[.45,-.5]],[[-.25,0],[.25,0]]], B: [[[-.4,-.5],[-.4,.5],[.15,.5],[.4,.25],[.1,0],[-.4,0]],[[.1,0],[.4,-.25],[.15,-.5],[-.4,-.5]]],
  C: [[[.4,.4],[.15,.5],[-.3,.35],[-.4,0],[-.3,-.35],[.15,-.5],[.4,-.4]]], D: [[[-.4,-.5],[-.4,.5],[.1,.5],[.4,.25],[.4,-.25],[.1,-.5],[-.4,-.5]]],
  E: [[[.4,.5],[-.4,.5],[-.4,-.5],[.4,-.5]],[[-.4,0],[.25,0]]], F: [[[-.4,-.5],[-.4,.5],[.4,.5]],[[-.4,0],[.25,0]]], G: [[[.4,.35],[.15,.5],[-.3,.35],[-.4,0],[-.3,-.35],[.15,-.5],[.4,-.3],[.4,0],[.05,0]]],
  1: [[[-.25,.25],[0,.5],[0,-.5]],[[-.3,-.5],[.3,-.5]]], 2: [[[-.4,.3],[-.15,.5],[.2,.5],[.4,.25],[.3,0],[-.4,-.5],[.4,-.5]]],
  3: [[[-.4,.4],[.05,.5],[.4,.3],[.05,0],[.4,-.3],[.05,-.5],[-.4,-.4]]], 4: [[[.2,-.5],[.2,.5],[-.4,-.15],[.4,-.15]]],
};

/** World bounds are measured after posing, including hats, raised hands and scale. */
function modelVerticalBounds(model) {
  model.root.computeWorldMatrix(true);
  let bottom = Infinity;
  let top = -Infinity;
  for (const mesh of model.meshes) {
    if (mesh.isDisposed()) continue;
    mesh.computeWorldMatrix(true);
    const bounds = mesh.getBoundingInfo().boundingBox;
    bottom = Math.min(bottom, bounds.minimumWorld.y);
    top = Math.max(top, bounds.maximumWorld.y);
  }
  const height = top - bottom;
  if (Number.isFinite(height) && height > 0) return { top, bottom, height: clamp(height, 0.3, 8) };
  const rootY = model.root.getAbsolutePosition().y;
  return { top: rootY + 2.1, bottom: rootY, height: 2.1 };
}

/** Measure rendered geometry, including hats, weapons and a model's own scale. */
export function getModelHeight(model) {
  return modelVerticalBounds(model).height;
}

/** Owns Babylon resources only. Authoritative units/events always arrive from the game. */
export function createArenaScene(engine, canvas = null, callbacks = {}) {
  const scene = new Scene(engine);
  scene.clearColor = Color4.FromHexString('#c6d5d5ff');
  scene.ambientColor = new Color3(0.48, 0.47, 0.4);
  scene.skipPointerMovePicking = false;
  const camera = new ArcRotateCamera('arena-camera', Math.PI / 2 + 0.22, 1.0, 24, new Vector3(0, 1.75, 0), scene);
  camera.mode = Camera.ORTHOGRAPHIC_CAMERA;
  camera.lowerBetaLimit = 0.48; camera.upperBetaLimit = 1.12;
  camera.lowerAlphaLimit = 0.7; camera.upperAlphaLimit = 2.4;
  camera.panningSensibility = 0; camera.inertia = 0.75;
  camera.minZ = 0.1; camera.maxZ = 90;
  if (canvas) {
    camera.attachControl(canvas, false); camera.inputs.removeByType('ArcRotateCameraMouseWheelInput');
    if (camera.inputs.attached.pointers) camera.inputs.attached.pointers.buttons = [2];
  }
  const sky = new HemisphericLight('warm-sky', new Vector3(0, 1, 0), scene);
  sky.intensity = 0.65; sky.groundColor = Color3.FromHexString('#78664d');
  const sun = new DirectionalLight('afternoon-sun', new Vector3(-0.6, -1, -0.4), scene);
  sun.position = new Vector3(8, 15, 8); sun.intensity = 0.7;
  sun.diffuse = Color3.FromHexString('#fff0cf');
  const shadow = new ShadowGenerator(1024, sun);
  shadow.usePoissonSampling = true; shadow.bias = 0.001; shadow.normalBias = 0.03; shadow.darkness = 0.3;
  const materials = new Map();
  const worldMaterials = acquireWorldMaterials(scene);
  const staticParts = [];
  const material = (key, color, { glow = 0, alpha = 1, unlit = false, surface = 'flat' } = {}) => {
    if (materials.has(key)) return materials.get(key);
    const mat = surface === 'flat' ? new StandardMaterial(key, scene) : worldMaterials.material(color, surface);
    mat.name = key;
    if (surface === 'flat') mat.diffuseColor = Color3.FromHexString(color);
    mat.specularColor = Color3.Black();
    mat.emissiveColor = Color3.FromHexString(color).scale(unlit ? 1 : glow);
    mat.disableLighting = unlit; mat.alpha = alpha; mat.backFaceCulling = false;
    materials.set(key, mat); return mat;
  };
  const decorate = (mesh, mat, castShadow = false) => {
    mesh.material = mat; mesh.isPickable = false; mesh.receiveShadows = true;
    mesh.metadata = { kind: 'environment', feature: mesh.name };
    if (castShadow) shadow.addShadowCaster(mesh);
    staticParts.push({ mesh, castShadow });
    return mesh;
  };
  const box = (name, x, y, z, width, height, depth, mat, cast = false) => {
    const mesh = CreateBox(name, { width, height, depth }, scene);
    mesh.position.set(x, y, z); return decorate(mesh, mat, cast);
  };
  const { floor, yellow: vaultGold } = buildVaultEnvironment(scene, { material, box, decorate });
  const ringMats = { blue: material('blue-ring', '#4b8496', { unlit: true }), red: material('red-ring', '#ba735b', { unlit: true }), selected: material('selected-ring', '#dfbd73', { unlit: true }) };
  const cells = [];
  for (let row = 0; row < 8; row++) for (let col = 0; col < 7; col++) {
    const p = hexToWorld(row, col);
    const mesh = CreateCylinder(`hex-${row}-${col}`, { diameter: HEX_RADIUS * 1.96, height: 0.12, tessellation: 6 }, scene);
    mesh.position.set(p.x, 0.105, p.z);
    mesh.rotation.y = Math.PI / 6;
    mesh.material = floor[(row * 3 + col * 5) % floor.length];
    mesh.receiveShadows = true; mesh.metadata = { kind: 'hex', ...arenaCell(row, col) };
    cells.push(mesh);
  }
  // A broken yellow center stripe keeps the opposing halves readable in 3D.
  for (const i of [-5, -3.7, -2.4, 2.4, 3.7, 5]) box(`center-mark-${i}`, i, 0.18, 0, 0.7, 0.025, 0.075, vaultGold);
  const hoverHex = CreateCylinder('hover-hex', { diameter: HEX_RADIUS * 1.9, height: 0.016, tessellation: 6 }, scene);
  hoverHex.material = material('hover-highlight', '#f4cc6e', { glow: 0.5, alpha: 0.45 });
  hoverHex.rotation.y = Math.PI / 6;
  hoverHex.isPickable = false; hoverHex.setEnabled(false);

  // Props are static and non-interactive. Merging them by material preserves
  // the exact geometry/UVs while avoiding a draw call for every rail stripe.
  const presentationFrame = feature => /^(vault-(foundation|deck|front-fascia|front-gold-trim|side-skirting|side-gold-trim|side-cutaway|side-service-pipe|pipe-collar|pipe-bracket))/.test(feature);
  const frameMeshes = [];
  const staticGroups = new Map();
  for (const part of staticParts) {
    part.framePiece = presentationFrame(part.mesh.metadata?.feature || part.mesh.name);
    const key = `${part.mesh.material.uniqueId}:${part.castShadow}:${part.mesh.receiveShadows}:${part.framePiece}`;
    if (!staticGroups.has(key)) staticGroups.set(key, []);
    staticGroups.get(key).push(part);
  }
  for (const group of staticGroups.values()) {
    if (group.length < 2) {
      group[0].mesh.metadata.framePiece = group[0].framePiece;
      if (group[0].framePiece) frameMeshes.push(group[0].mesh);
      group[0].mesh.freezeWorldMatrix(); continue;
    }
    const casts = group[0].castShadow;
    const receiveShadows = group[0].mesh.receiveShadows;
    const features = group.map(part => part.mesh.metadata?.feature || part.mesh.name);
    if (casts) group.forEach(part => shadow.removeShadowCaster(part.mesh));
    const merged = Mesh.MergeMeshes(group.map(part => part.mesh), true, true);
    if (merged) {
      merged.name = `environment-static-${merged.material.name}-${casts ? 'shadow' : 'plain'}`;
      merged.metadata = { kind: 'environment', features, framePiece: group[0].framePiece };
      merged.isPickable = false; merged.receiveShadows = receiveShadows; merged.freezeWorldMatrix();
      if (group[0].framePiece) frameMeshes.push(merged);
      if (casts) shadow.addShadowCaster(merged);
    }
  }

  // The campaign uses a wide game viewport. Continue the room into quiet service
  // bays rather than exposing the scene's clear color beside a small diorama.
  // Build on demand so other modes retain their original room and draw budget.
  let campaignSurroundings = null;
  const createCampaignSurroundings = () => {
    const root = new TransformNode('campaign-vault-service-bays', scene);
    const pieces = [];
    const cream = material('vault-cream', '#ead9b3', { surface: 'concrete' });
    const blue = material('vault-blue', '#34799d', { surface: 'paintedmetal' });
    const deepBlue = material('vault-deep-blue', '#254d68', { surface: 'paintedmetal' });
    const gold = material('vault-yellow', '#efbc48', { surface: 'paintedmetal' });
    const steel = material('vault-pipe-steel', '#77939b', { surface: 'steel' });
    const bayFloor = material('campaign-bay-floor', '#d9ceb2', { surface: 'concrete' });
    const add = (mesh, mat) => { mesh.material = mat; mesh.isPickable = false; mesh.receiveShadows = false; pieces.push(mesh); return mesh; };
    const bayBox = (name, x, y, z, width, height, depth, mat) => {
      const mesh = CreateBox(`campaign-${name}`, { width, height, depth }, scene);
      mesh.position.set(x, y, z); return add(mesh, mat);
    };
    const pipe = (name, x, length, diameter, mat) => {
      const mesh = CreateCylinder(`campaign-${name}`, { height: length, diameter, tessellation: 10 }, scene);
      mesh.rotation.z = Math.PI / 2; mesh.position.set(x, 4.7, -6.03); return add(mesh, mat);
    };
    for (const sign of [-1, 1]) {
      // All additions begin outside the original playing deck (|x| >= 6.65).
      bayBox(`bay-foundation-${sign}`, sign * 12.5, -.52, .3, 11.7, .55, 15.4, deepBlue);
      bayBox(`bay-floor-${sign}`, sign * 12.5, -.16, .3, 11.7, .2, 15.4, bayFloor);
      bayBox(`bay-rear-wall-${sign}`, sign * 12.5, 2.9, -6.63, 11.7, 5.9, .38, cream);
      bayBox(`bay-wainscot-${sign}`, sign * 12.5, .86, -6.40, 11.7, 1.65, .12, blue);
      bayBox(`bay-wall-stripe-${sign}`, sign * 12.5, 1.75, -6.30, 11.7, .17, .12, gold);
      bayBox(`bay-rear-lintel-${sign}`, sign * 12.5, 5.86, -6.58, 11.7, .5, .76, deepBlue);
      pipe(`bay-service-pipe-${sign}`, sign * 12.5, 11.6, .18, steel);
      for (const position of [9.1, 13]) {
        const x = sign * position;
        bayBox(`bay-column-${x}`, x, 2.9, -6.2, .24, 5.8, .34, deepBlue);
        bayBox(`bay-column-foot-${x}`, x, .18, -6.05, .45, .36, .75, gold);
        pipe(`bay-pipe-collar-${x}`, x, .16, .29, blue);
      }
      for (const position of [8.0, 11.0]) {
        const x = sign * position;
        bayBox(`bay-service-panel-frame-${x}`, x, 2.95, -6.39, 1.45, 1.9, .07, deepBlue);
        bayBox(`bay-service-panel-${x}`, x, 2.95, -6.32, 1.25, 1.65, .04, blue);
        bayBox(`bay-service-panel-handle-${x}`, x + .4, 2.95, -6.27, .065, .3, .045, gold);
      }
    }
    const fans = buildServiceChannels(scene, { add, blue, deepBlue, gold, steel, cream });
    const groups = new Map();
    for (const mesh of pieces) {
      const key = mesh.material.uniqueId;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(mesh);
    }
    const meshes = [];
    for (const group of groups.values()) {
      const features = group.map(mesh => mesh.name);
      const merged = group.length === 1 ? group[0] : Mesh.MergeMeshes(group, true, true);
      if (!merged) continue;
      merged.name = `campaign-surroundings-${merged.material.name}`;
      merged.metadata = { kind: 'environment', campaignOnly: true, features };
      merged.isPickable = false; merged.receiveShadows = false; merged.parent = root;
      merged.freezeWorldMatrix(); meshes.push(merged);
    }
    fans.forEach(fan => { fan.parent = root; });
    return { root, meshes, fans };
  };

  const actors = new Map();
  const effects = new Map();
  let current = { units: [], time: 0, events: [], selection: null, readOnly: false, activeSide: 'blue', boardMode: 'full', borderless: true, benchCount: 9, benchHoverIndex: null, paused: false, live: false, playing: false, playbackSpeed: 1, presentationSpeed: 1, particleFx: true, abilityVfx: true, reducedAnimations: false, allowedRows: null, pendingPlacement: null };
  const isAllowedCell = cell => !!cell && (!current.allowedRows || (current.allowedRows[cell.side] || []).includes(cell.row));
  let campaignDeck = null;
  const benchCapacity = () => Math.max(9, Number.isInteger(current.benchCount) ? current.benchCount : 9);
  const actorPosition = unit => vector(unit.zone === 'bench' ? campaignBenchSlotPosition(unit.benchIndex ?? unit.localIndex, benchCapacity()) : hexToWorld(unit.row, unit.col));
  // Campaign keeps both halves of the training floor in view. Its deployment
  // restrictions still control picking; they no longer remove the opponent half.
  const boardView = () => current.boardMode === 'campaign' ? 'campaign'
    : current.boardMode === 'blue' || (!current.readOnly && current.allowedRows && !(current.allowedRows.red || []).length && (current.allowedRows.blue || []).length) ? 'blue' : 'full';
  const borderlessCampaign = () => boardView() === 'campaign' && current.borderless !== false;
  let openRoomFloor = null;
  const applyPresentation = () => {
    const borderless = borderlessCampaign();
    for (const mesh of frameMeshes) mesh.setEnabled(!borderless);
    if (borderless && !openRoomFloor) {
      // Each patch keeps UVs within the concrete atlas cell. Merging preserves
      // that tiling in one draw, without stretching a single texture over the room.
      const patches = [];
      for (let x = -29; x < 30; x += 2) for (let z = -24; z < 25; z += 2) {
        const patch = CreatePlane('campaign-floor-patch', { width: 2, height: 2 }, scene);
        // Sit immediately beneath the caps, hiding their extrusion in the open
        // room while preserving the cap surface, selection rings and picking.
        patch.rotation.x = Math.PI / 2; patch.position.set(x, .15, z);
        patch.material = floor[0]; patches.push(patch);
      }
      openRoomFloor = Mesh.MergeMeshes(patches, true, true);
      shadeServiceFloor(openRoomFloor);
      openRoomFloor.name = 'campaign-borderless-room-floor';
      openRoomFloor.isPickable = false; openRoomFloor.receiveShadows = true;
      openRoomFloor.metadata = { kind: 'environment', feature: 'campaign-open-floor', borderlessFloor: true, patches: patches.length };
      openRoomFloor.freezeWorldMatrix();
    }
    openRoomFloor?.setEnabled(borderless);
    scene.clearColor = Color4.FromHexString(borderless ? '#a8aaa0ff' : '#c6d5d5ff');
    // Borderless is an aligned room view. The optional frame retains free orbit.
    camera.lowerAlphaLimit = borderless ? Math.PI / 2 : .7;
    camera.upperAlphaLimit = borderless ? Math.PI / 2 : 2.4;
    camera.lowerBetaLimit = borderless ? .97 : .48;
    camera.upperBetaLimit = borderless ? 1.06 : 1.12;
  };
  const mutedTile = material('unavailable-tile', '#b5c4c3', { surface: 'concrete' });
  const readyTile = material('deployment-ready-tile', '#ebd185', { surface: 'paintedmetal' });
  let campaignOpponentTiles = null;
  let campaignSeams = null;
  let campaignLegalSeams = null, campaignLegalKey = '';
  let campaignCellRings = [];
  const prepareCampaignFloor = () => {
    if (!campaignOpponentTiles) campaignOpponentTiles = ['#9ca89a', '#98a495', '#9fa99c', '#9aa697']
      .map((color, index) => material(`campaign-opponent-floor-${index}`, color, { surface: 'concrete' }));
    if (!campaignSeams) {
      const lines = cells.map(cell => {
        const positions = cell.getVerticesData('position'), ring = new Map();
        cell.computeWorldMatrix(true);
        for (let offset = 0; offset < positions.length; offset += 3) {
          const x = positions[offset], y = positions[offset + 1], z = positions[offset + 2];
          if (y < .05 || x * x + z * z < HEX_RADIUS * HEX_RADIUS * .8) continue;
          ring.set(`${x.toFixed(4)},${z.toFixed(4)}`, new Vector3(x, y + .008, z));
        }
        const corners = [...ring.values()].sort((a, b) => Math.atan2(a.z, a.x) - Math.atan2(b.z, b.x));
        return [...corners, corners[0]].map(point => Vector3.TransformCoordinates(point, cell.getWorldMatrix()));
      });
      campaignCellRings = lines;
      campaignSeams = CreateLineSystem('campaign-floor-seams', { lines, useVertexAlpha: true }, scene);
      campaignSeams.color = Color3.FromHexString('#839381'); campaignSeams.alpha = .22;
      campaignSeams.isPickable = false; campaignSeams.metadata = { kind: 'campaign-grid', hexCount: cells.length };
    }
  };
  let coordinateMesh = null;
  let coordinateKey = '';
  let zoomLevel = 1;
  let inspectedKey = null;
  let inspectionHalfHeight = 2.4;
  let disposed = false;
  let motionTime = 0;
  let sampleMotionTime = 0;
  let destinations = new Map();
  const campaignFloorPoints = [], campaignActorPositions = [];
  for (let row = 0; row < 8; row++) for (let col = 0; col < 7; col++) {
    const center = hexToWorld(row, col);
    for (let corner = 0; corner < 6; corner++) {
      const angle = Math.PI / 6 + corner * Math.PI / 3;
      campaignFloorPoints.push(new Vector3(center.x + Math.cos(angle) * HEX_RADIUS, .165, center.z + Math.sin(angle) * HEX_RADIUS));
    }
    campaignActorPositions.push(center);
  }
  const campaignFramePoints = [...campaignFloorPoints, ...campaignActorPositions.map(center => new Vector3(center.x, 3.9, center.z))];
  // Preserve the setting's recognizable door without reserving space for the
  // entire tall rear wall. The playing surface remains the main subject.
  for (const x of [-.65, .65]) for (const y of [2.4, 3.7]) campaignFramePoints.push(new Vector3(x, y, -6.39));
  let campaignStandingClearance = 2.6;
  const campaignClearance = () => {
    // Reserve every combat position for this roster's measured standing height.
    // Retain the maximum as units move, fall or leave so combat never pumps zoom.
    for (const actor of actors.values()) if (actor.unit.zone !== 'bench') campaignStandingClearance = Math.max(campaignStandingClearance, actor.standingHeight + .5);
    return campaignStandingClearance;
  };
  const cameraPose = () => [camera.alpha, camera.beta, camera.target.x, camera.target.y, camera.target.z, benchCapacity(), borderlessCampaign() ? campaignClearance() : ''].join(':');
  const benchFramePoints = () => {
    const bounds = campaignBenchBounds(benchCapacity()), points = [];
    for (const x of [bounds.minX, bounds.maxX]) for (const z of [bounds.minZ, bounds.maxZ]) points.push(new Vector3(x, .16, z));
    for (let index = 0; index < benchCapacity(); index++) {
      const position = campaignBenchSlotPosition(index, benchCapacity());
      points.push(new Vector3(position.x, 2.05, position.z));
    }
    return points;
  };
  let fittedCampaignPose = '';
  const resize = () => {
    const aspect = engine.getRenderWidth() / Math.max(1, engine.getRenderHeight());
    if (!inspectedKey && boardView() === 'campaign') {
      // Fit in view space instead of applying a wide fixed room margin. This
      // keeps the board large on a short landscape canvas and complete on a
      // square/narrow canvas, including after a player orbits the camera.
      fittedCampaignPose = cameraPose();
      const view = camera.getViewMatrix(true);
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      // The open room may crop decorative wall art. Only the framed view reserves
      // the door number; both views retain all 56 caps and standing actor HUDs.
      const points = [...(borderlessCampaign() ? [...campaignFloorPoints, ...campaignActorPositions.map(center => new Vector3(center.x, campaignClearance(), center.z))] : campaignFramePoints), ...benchFramePoints()];
      for (const point of points) {
        const projected = Vector3.TransformCoordinates(point, view);
        minX = Math.min(minX, projected.x); maxX = Math.max(maxX, projected.x);
        minY = Math.min(minY, projected.y); maxY = Math.max(maxY, projected.y);
      }
      // The floating timeline sits above the rear row at all zoom resets.
      if (borderlessCampaign()) maxY += .6;
      const centerX = (minX + maxX) / 2, centerY = (minY + maxY) / 2;
      const halfHeight = Math.max((maxY - minY) / 2 + .27, ((maxX - minX) / 2 + .42) / Math.max(.1, aspect)) * zoomLevel;
      camera.orthoTop = centerY + halfHeight; camera.orthoBottom = centerY - halfHeight;
      camera.orthoLeft = centerX - halfHeight * aspect; camera.orthoRight = centerX + halfHeight * aspect;
      return;
    }
    const halfHeight = (inspectedKey
      ? inspectionHalfHeight * Math.max(1, 0.75 / Math.max(0.45, aspect))
      : Math.max(boardView() === 'blue' ? 5.6 : 7.2, (boardView() === 'blue' ? 6.6 : 7.8) / Math.max(0.45, aspect))) * zoomLevel;
    camera.orthoTop = halfHeight; camera.orthoBottom = -halfHeight;
    camera.orthoLeft = -halfHeight * aspect; camera.orthoRight = halfHeight * aspect;
  };
  const resetCamera = () => {
    inspectedKey = null;
    camera.inertialAlphaOffset = camera.inertialBetaOffset = camera.inertialRadiusOffset = 0;
    camera.inertialPanningX = camera.inertialPanningY = 0;
    const campaign = boardView() === 'campaign';
    camera.alpha = Math.PI / 2 + (campaign ? 0 : 0.22); camera.beta = campaign ? 1.03 : 1.0;
    camera.target.set(0, campaign ? 1.45 : boardView() === 'blue' ? 2.5 : 1.75, campaign ? -.15 : boardView() === 'blue' ? 1.5 : 0);
    zoomLevel = 1; resize();
  };
  const findActor = reference => {
    if (typeof reference === 'string') return actors.get(reference) || [...actors.values()].find(actor => actor.unit.instanceId === reference || actor.key.replace(/^(blue|red):/, '') === reference);
    if (reference?.uid && actors.has(reference.uid)) return actors.get(reference.uid);
    return reference ? [...actors.values()].find(actor => isSelectedActor(actor.unit, reference)) : null;
  };
  const focusUnit = reference => {
    if (disposed) return false;
    const actor = findActor(reference);
    if (!actor) return false;
    actor.modelHeight = getModelHeight(actor.model);
    inspectedKey = actor.key;
    inspectionHalfHeight = Math.max(2.4, actor.modelHeight * 0.95 + 0.2);
    camera.target.copyFrom(actor.position).addInPlace(new Vector3(0, actor.modelHeight * 0.5, 0));
    camera.beta = borderlessCampaign() ? 1.03 : 1.05;
    zoomLevel = 1; resize();
    return true;
  };
  const zoom = factor => { zoomLevel = clamp(zoomLevel * factor, 0.6, 1.65); resize(); };
  const onWheel = event => { event.preventDefault(); zoom(event.deltaY > 0 ? 1.08 : 0.92); };
  canvas?.addEventListener('wheel', onWheel, { passive: false });

  const identity = Matrix.Identity();
  let lastBenchLayout = '';
  const companion = callbacks.tacticianAnchor && canvas ? createTacticianMotion(callbacks.tacticianAnchor, camera, canvas) : null;
  const getBenchLayout = () => {
    if (disposed || boardView() !== 'campaign') return [];
    const rect = canvas?.getBoundingClientRect?.();
    const width = rect?.width || engine.getRenderWidth(), height = rect?.height || engine.getRenderHeight();
    const viewport = camera.viewport.toGlobal(width, height), transform = camera.getTransformationMatrix();
    const result = [];
    for (let index = 0; index < benchCapacity(); index++) {
      const position = campaignBenchSlotPosition(index, benchCapacity());
      const actor = [...actors.values()].find(entry => entry.unit.zone === 'bench' && entry.unit.benchIndex === index);
      const points = [];
      for (const x of [-.61, .61]) for (const z of [-.76, .76]) points.push(new Vector3(position.x + x, .17, position.z + z));
      if (actor) for (const x of [-.55, .55]) points.push(new Vector3(position.x + x, position.y + actor.standingHeight + .08, position.z));
      const screen = points.map(point => Vector3.Project(point, identity, transform, viewport));
      const left = Math.max(0, Math.min(...screen.map(point => point.x))), right = Math.min(width, Math.max(...screen.map(point => point.x)));
      const top = Math.max(0, Math.min(...screen.map(point => point.y))), bottom = Math.min(height, Math.max(...screen.map(point => point.y)));
      if (right > left && bottom > top) result.push({ index, x: left, y: top, width: right - left, height: bottom - top });
    }
    return result;
  };
  const publishBenchLayout = () => {
    const slots = getBenchLayout();
    const signature = JSON.stringify(slots.map(slot => [slot.index, ...['x','y','width','height'].map(key => Math.round(slot[key] * 10) / 10)]));
    if (signature !== lastBenchLayout) { lastBenchLayout = signature; callbacks.onBenchLayout?.(slots); }
  };

  const enemyHealth = material('health-red', '#fa5140', { unlit: true });
  const contactMaterial = material('contact-shadow', '#071925', { unlit: true, alpha: .31 });
  const healthMaterial = material('health-green', '#74e575', { unlit: true });
  const manaMaterial = material('ap-cyan', '#64c8e9', { unlit: true });
  const barBackground = material('bar-background', '#08171b', { unlit: true });
  const makeBar = (name, root, y, fillMaterial) => {
    const background = CreatePlane(`${name}-background`, { width: 1.12, height: y > 0 ? .145 : .085 }, scene);
    background.parent = root; background.position.y = y; background.material = barBackground; background.isPickable = false;
    const fill = CreatePlane(`${name}-fill`, { width: 1.06, height: y > 0 ? .094 : .052 }, scene);
    fill.parent = background; fill.position.z = -0.008; fill.material = fillMaterial; fill.isPickable = false;
    return { root: background, fill };
  };
  const bindModel = (actor, model) => {
    actor.model = model;
    actor.modelHeight = getModelHeight(model);
    actor.standingHeight = actor.modelHeight;
    actor.baseStandingHeight = actor.modelHeight;
    actor.baseScaling = model.root.scaling.clone();
    model.meshes.forEach(mesh => { mesh.metadata = { ...mesh.metadata, kind: 'unit', uid: actor.key }; mesh.isPickable = true; shadow.addShadowCaster(mesh); });
  };
  const disposeActor = actor => {
    if (drag?.actor === actor) cancelDrag();
    actor.removed = true;
    actor.model.meshes.forEach(mesh => shadow.removeShadowCaster(mesh));
    actor.model.dispose(); actor.hud.dispose(); actor.ring.dispose(); actor.contact.dispose();
  };
  const makeActor = unit => {
    const key = actorKey(unit);
    const requestedModel = unit.modelId || unit.id;
    const modelId = Object.hasOwn(SHELTER_MODEL_CATALOG, requestedModel) ? requestedModel : 'preston';
    const customModel = callbacks.modelFactory?.(scene, unit);
    const createCharacter = unit.illustration ? createEncounterCharacter : createShelterCharacter;
    const model = customModel || createCharacter(scene, { unitId: unit.illustration || modelId, stars: unit.stars || 1, side: unit.side, uid: key });
    const contact = CreateCylinder(`${key}-contact`, { height: .005, diameter: 1.05, tessellation: 24 }, scene);
    contact.material = contactMaterial; contact.isPickable = false; contact.scaling.z = .64;
    const hud = new TransformNode(`${key}-hud`, scene);
    hud.billboardMode = Mesh.BILLBOARDMODE_ALL;
    const ring = CreateTorus(`${key}-team-ring`, { diameter: 1, thickness: 0.065, tessellation: 32 }, scene);
    ring.material = ringMats[unit.side] || ringMats.blue; ring.isPickable = false;
    const actor = { key, unit, model, hud, ring, contact, health: makeBar(`${key}-health`, hud, 0.08, unit.side === 'red' ? enemyHealth : healthMaterial), mana: makeBar(`${key}-ap`, hud, -0.035, manaMaterial), position: actorPosition(unit), from: null, target: null, elapsed: 0, duration: 0, removed: false };
    bindModel(actor, model);
    if (!customModel && model.source !== 'illustrated-cutout') createModelCharacter(scene, { unitId: modelId, stars: unit.stars || 1, side: unit.side, uid: key }).then(imported => {
      if (!imported) return;
      if (disposed || actor.removed || actors.get(key) !== actor) { imported.dispose(); return; }
      actor.model.meshes.forEach(mesh => shadow.removeShadowCaster(mesh));
      actor.model.dispose(); bindModel(actor, imported);
    }).catch(() => { /* Procedural characters remain available if an optional local model fails. */ });
    return actor;
  };
  const createEffect = (key, event) => createCombatEffect(scene, {
    key, event, events: current.events, source: findActor(event.sourceUid), target: findActor(event.targetUid), material,
  });
  const fxOptions = () => ({
    particleFx: current.particleFx !== false,
    abilityVfx: current.abilityVfx !== false,
    reducedAnimations: !!current.reducedAnimations,
  });
  const update = incoming => {
    if (disposed) return;
    const priorMode = boardView();
    const priorBorderless = borderlessCampaign();
    const previousTime = current.time;
    const wasPlaying = current.playing;
    current = { ...current, ...incoming, units: incoming.units ?? current.units };
    const presentationChanged = priorMode !== boardView() || priorBorderless !== borderlessCampaign();
    if (presentationChanged) applyPresentation();
    if (boardView() === 'campaign' && !campaignSurroundings) campaignSurroundings = createCampaignSurroundings();
    campaignSurroundings?.root.setEnabled(boardView() === 'campaign');
    if (boardView() === 'campaign') prepareCampaignFloor();
    campaignSeams?.setEnabled(boardView() === 'campaign');
    if (boardView() === 'campaign' && !campaignDeck) campaignDeck = createCampaignDeck(scene, { material, benchCount: benchCapacity() });
    campaignDeck?.root.setEnabled(boardView() === 'campaign');
    if (campaignDeck) {
      const selected = current.units.find(unit => unit.zone === 'bench' && isSelectedActor(unit, current.selection));
      campaignDeck.setState({ benchCount: benchCapacity(), selectedIndex: selected?.benchIndex ?? null,
        hoverIndex: current.benchHoverIndex, phase: current.readOnly ? 'combat' : 'prep' });
    }
    if (drag && (current.readOnly || !isAllowedCell(arenaCell(drag.actor.unit.row, drag.actor.unit.col)))) cancelDrag();
    if (current.time !== previousTime || current.playing !== wasPlaying) sampleMotionTime = motionTime;
    const valid = current.units.filter(unit => unit.zone === 'bench'
      ? boardView() === 'campaign' && !!campaignBenchSlotPosition(unit.benchIndex ?? unit.localIndex, benchCapacity())
      : Number.isInteger(unit.row) && Number.isInteger(unit.col) && arenaCell(unit.row, unit.col));
    const advancing = boardView() === 'campaign' && current.live;
    destinations = advancing ? campaignDestinations(valid, current.time < previousTime ? new Map() : destinations) : new Map();
    const liveKeys = new Set(valid.map(actorKey));
    for (const [key, actor] of actors) if (!liveKeys.has(key)) { disposeActor(actor); actors.delete(key); }
    for (const unit of valid) {
      const key = actorKey(unit);
      let actor = actors.get(key);
      if (actor && (actor.unit.illustration !== unit.illustration || actor.unit.id !== unit.id || actor.unit.modelId !== unit.modelId || actor.unit.stars !== unit.stars || actor.unit.side !== unit.side)) { disposeActor(actor); actors.delete(key); actor = null; }
      if (!actor) { actor = makeActor(unit); actors.set(key, actor); }
      const presentationScale = Number.isFinite(unit.presentationScale) ? clamp(unit.presentationScale, .7, 1.4) : 1;
      const scale = (boardView() === 'campaign' ? unit.zone === 'bench' ? .56 : .70 : 1) * presentationScale;
      actor.model.root.scaling.copyFrom(actor.baseScaling).scaleInPlace(scale);
      actor.standingHeight = actor.baseStandingHeight * scale;
      const destination = destinations.has(key) ? vector(destinations.get(key)) : actorPosition(unit);
      const changed = Vector3.DistanceSquared(actor.target || actor.position, destination) > .001;
      const replayStep = current.playing && current.time > previousTime && current.time - previousTime <= .4;
      // Do not restart a step on each 100 ms combat snapshot, or advance it while paused.
      if (advancing && !unit.alive) {
        actor.from = actor.target = null;
      } else if (changed && (advancing || replayStep) && current.readOnly && !current.reducedAnimations) {
        actor.from = actor.position.clone(); actor.target = destination; actor.elapsed = 0;
        actor.duration = advancing ? clamp(Vector3.Distance(actor.position, destination) * .07, .15, current.time < .3 ? .28 : .4)
          : .18 / clamp(current.playbackSpeed || 1, .25, 4);
      } else if (changed || !current.live && !current.playing && !current.paused) {
        actor.position.copyFrom(destination); actor.from = actor.target = null;
      }
      actor.unit = unit;
      actor.model.root.position.copyFrom(actor.dragPosition || actor.position);
      // A rewind/new fight must not reuse a death that happened in the future.
      if (current.time < previousTime || unit.alive !== false && unit.hp > 0) {
        actor.deathMotionStarted = null; actor.observedDeathAt = null;
      }
      const selected = isSelectedActor(unit, current.selection);
      actor.model.setSelected(selected);
      actor.ring.material = selected ? ringMats.selected : ringMats[unit.side] || ringMats.blue;
      actor.ring.scaling.setAll(selected ? 1.1 : 1);
      actor.hud.scaling.setAll(boardView() === 'campaign' ? .86 : 1);
      actor.ring.setEnabled(unit.zone !== 'bench' && unit.alive !== false && unit.hp > 0);
      actor.hud.setEnabled(unit.showHud !== false && unit.alive !== false && unit.hp > 0);
      const health = clamp((unit.hp ?? 1) / Math.max(1, unit.maxHp || 1), 0, 1);
      const mana = clamp((unit.ap || 0) / Math.max(1, unit.apMax || 1), 0, 1);
      actor.health.fill.scaling.x = Math.max(0.001, health); actor.health.fill.position.x = (health - 1) * .53;
      actor.mana.fill.scaling.x = Math.max(0.001, mana); actor.mana.fill.position.x = (mana - 1) * .53;
      actor.mana.root.setEnabled((unit.apMax || 0) > 0);
    }
    const desiredEffects = new Set();
    (current.events || []).forEach(event => {
      const age = current.time - event.time;
      if (age < -1e-7 || age > COMBAT_EFFECT_SECONDS || !shouldRenderCombatEffect(event, current.events, fxOptions())) return;
      const key = `${event.time}-${event.type}-${event.sourceUid}-${event.targetUid}`;
      desiredEffects.add(key);
      if (!effects.has(key)) { const effect = createEffect(key, event); if (effect) effects.set(key, effect); }
    });
    for (const [key, effect] of effects) if (!desiredEffects.has(key)) { effect.dispose(); effects.delete(key); }
    if (presentationChanged) resetCamera();
    if (inspectedKey) {
      const inspected = actors.get(inspectedKey);
      if (!inspected) resetCamera();
      else { inspectionHalfHeight = Math.max(2.4, inspected.modelHeight * 0.95 + 0.2); resize(); }
    }
    cells.forEach(cell => {
      cell.setEnabled(boardView() !== 'blue' || cell.metadata.globalRow >= 4);
      cell.isPickable = current.readOnly || isAllowedCell(cell.metadata);
      const campaign = boardView() === 'campaign';
      const tileIndex = (cell.metadata.globalRow * 3 + cell.metadata.col * 5) % floor.length;
      cell.material = !campaign && cell.isPickable && current.pendingPlacement && !current.readOnly ? readyTile
        : campaign && cell.metadata.side === 'red' ? campaignOpponentTiles[tileIndex]
          : cell.isPickable || campaign ? floor[tileIndex] : mutedTile;
      cell.visibility = cell.isPickable || campaign ? 1 : 0.28;
      cell.renderOutline = !!(current.pendingPlacement || campaign && current.selection) && !current.readOnly && cell.isPickable;
      cell.outlineColor = Color3.FromHexString('#f4cc6e'); cell.outlineWidth = 0.025;
    });
    const legal = boardView() === 'campaign' && !current.readOnly ? cells.filter(cell => cell.metadata.side === 'blue' && isAllowedCell(cell.metadata)) : [];
    const legalKey = legal.map(cell => cell.name).join(',');
    if (legalKey !== campaignLegalKey) {
      campaignLegalSeams?.dispose(); campaignLegalSeams = null; campaignLegalKey = legalKey;
      if (legal.length) {
        campaignLegalSeams = CreateLineSystem('campaign-deployment-seams', { lines: legal.map(cell => campaignCellRings[cells.indexOf(cell)]), useVertexAlpha: true }, scene);
        campaignLegalSeams.isPickable = false; campaignLegalSeams.alpha = .8;
      }
    }
    if (campaignLegalSeams) campaignLegalSeams.color = Color3.FromHexString(current.pendingPlacement ? '#e5be57' : '#438b96');
    const labeled = !current.readOnly && current.allowedRows ? cells.filter(cell => cell.isPickable && cell.isEnabled()) : [];
    const nextCoordinateKey = labeled.map(cell => cell.name).join(',');
    if (nextCoordinateKey !== coordinateKey) {
      coordinateMesh?.dispose(); coordinateMesh = null; coordinateKey = nextCoordinateKey;
      if (labeled.length) {
        const lines = labeled.flatMap(cell => {
          const text = `${String.fromCharCode(65 + cell.metadata.col)}${cell.metadata.row + 1}`;
          return [...text].flatMap((letter, index) => COORDINATE_GLYPHS[letter].map(stroke => stroke.map(([x, y]) => new Vector3(cell.position.x - (index - .5) * .22 - x * .18, 0.18, cell.position.z + .48 - y * .24))));
        });
        coordinateMesh = CreateLineSystem('deployment-coordinates', { lines }, scene);
        coordinateMesh.isPickable = false;
      }
    }
    if (coordinateMesh) coordinateMesh.color = Color3.FromHexString(current.pendingPlacement ? '#594326' : '#4b5149');
  };
  const render = (deltaSeconds = 1 / 60) => {
    if (disposed) return;
    if (!inspectedKey && boardView() === 'campaign' && fittedCampaignPose !== cameraPose()) resize();
    const delta = clamp(deltaSeconds, 0, 0.1);
    const activeDelta = current.paused ? 0 : delta;
    motionTime += activeDelta;
    if (campaignSurroundings && boardView() === 'campaign' && !current.reducedAnimations) {
      campaignSurroundings.fans.forEach((fan, i) => { fan.rotation.y = motionTime * (i ? .74 : -.74); });
    }
    const playbackSpeed = clamp(current.playbackSpeed || 1, 0.25, 4);
    const presentationSpeed = clamp(current.presentationSpeed || 1, 0.25, 4);
    const replayTime = current.time + (current.playing ? clamp(motionTime - sampleMotionTime, 0, 0.25 / playbackSpeed) * playbackSpeed : 0);
    const fighters = current.units.filter(unit => unit.zone !== 'bench');
    const finished = fighters.length > 0 && ['blue', 'red'].some(side => fighters.some(unit => unit.side === side)
      && !fighters.some(unit => unit.side === side && unit.alive !== false && unit.hp > 0));
    const winningSide = finished ? ['blue', 'red'].find(side => fighters.some(unit => unit.side === side && unit.alive !== false && unit.hp > 0)) || null : null;
    const effectTime = current.live ? current.time + clamp(motionTime - sampleMotionTime, 0, finished ? 1.5 : .12) : replayTime;
    for (const actor of actors.values()) {
      if (actor.target) {
        actor.elapsed += activeDelta;
        const progress = clamp(actor.elapsed / actor.duration, 0, 1);
        Vector3.LerpToRef(actor.from, actor.target, progress * progress * (3 - 2 * progress), actor.position);
        if (progress >= 1) actor.from = actor.target = null;
      }
    }
    // Finish every step before computing any opponent's aim.
    const cameraRight = camera.getDirection(Vector3.Right());
    const cameraUp = camera.getDirection(Vector3.Up());
    const lastDeath = finished ? current.events.findLast(event => event.type === 'death' && event.time <= effectTime)?.time : null;
    for (const actor of actors.values()) {
      const displayPosition = actor.dragPosition || actor.position;
      actor.model.root.position.copyFrom(displayPosition);
      actor.ring.position.copyFrom(displayPosition); actor.ring.position.y += 0.012;
      const reserve = actor.unit.zone === 'bench';
      const presentation = actorCombatPresentation(actor.unit, effectTime, reserve ? [] : current.events);
      if (reserve) { presentation.action = 'idle'; presentation.targetUid = null; }
      const alive = actor.unit.alive !== false && actor.unit.hp > 0;
      actor.contact.position.copyFrom(displayPosition); actor.contact.position.y += .009;
      actor.contact.visibility = alive ? 1 : 0;
      if (presentation.action === 'windup' && actor.unit.windupDuration) {
        presentation.attackProgress = clamp(1 - (actor.unit.windupRemaining - (effectTime - current.time)) / actor.unit.windupDuration, 0, 1);
      } else if (presentation.attackAge != null && ['attack', 'idle', 'hit'].includes(presentation.action)) {
        // Age stays in simulation seconds. Each rig samples its own recovery envelope.
        delete presentation.attackProgress;
        presentation.action = presentation.attackAge * presentationSpeed < cutoutAttackProfile(presentation, actor.unit.modelId).duration
          ? 'attack' : presentation.hitAge !== null ? 'hit' : 'idle';
      }
      if (actor.unit.previewPose && !current.live) {
        // Preview the complete action including rest, rather than rapid-fire looping recoil.
        const cycle = (motionTime * presentationSpeed) % 1.45;
        if (actor.unit.previewPose === 'attack') {
          const windup = presentation.attackMode === 'melee' ? .2 : .3;
          const duration = cutoutAttackProfile(presentation, actor.unit.modelId || actor.unit.id).duration;
          presentation.action = cycle < windup ? 'windup' : cycle < windup + duration ? 'attack' : 'idle';
          presentation.attackProgress = cycle < windup ? cycle / windup : (cycle - windup) / duration;
        } else if (actor.unit.previewPose === 'hit') presentation.hitAge = cycle;
        else if (actor.unit.previewPose === 'dodge') presentation.dodgeAge = cycle;
      }
      const finishedAt = lastDeath ?? current.time;
      if (!reserve && alive && winningSide === actor.unit.side && effectTime - finishedAt >= .65) presentation.action = 'victory';
      const killer = findActor(presentation.killerUid);
      if (!presentation.killerWeaponType && killer) presentation.killerWeaponType = actorWeaponProfile(killer.unit).weaponType;
      const aimAt = ['attack','ability'].includes(presentation.action) ? presentation.targetUid : actor.unit.opponentUid;
      const target = reserve || presentation.action === 'victory' ? null : alive
        ? findActor(aimAt || presentation.targetUid || actor.unit.targetUid) : killer;
      const direction = target ? target.position.subtract(actor.position) : new Vector3(0, 0, !current.readOnly ? 1 : actor.unit.side === 'blue' ? -1 : 1);
      if (reserve) actor.model.root.rotation.y = 0;
      else if (direction.lengthSquared() > 0.001) actor.model.root.rotation.y = Math.atan2(direction.x, direction.z);
      if (!alive && (current.live || !current.readOnly)) {
        if (presentation.deathStartedAt != null && presentation.deathStartedAt !== actor.observedDeathAt) {
          actor.deathMotionStarted = motionTime - (presentation.deathAge ?? 0);
          actor.observedDeathAt = presentation.deathStartedAt;
        }
        actor.deathMotionStarted ??= motionTime - (presentation.deathAge ?? 0);
        presentation.deathAge = Math.max(0, motionTime - actor.deathMotionStarted);
        presentation.deathProgress = clamp(presentation.deathAge / .8, 0, 1);
      }
      // Gallery/manual attacks cycle; authoritative combat uses each shot's age.
      if (!actor.unit.previewPose && presentation.action !== 'windup' && presentation.attackStartedAt == null && actor.unit.attackProgress == null) {
        delete presentation.attackProgress; delete presentation.attackAge;
      }
      if (target && Math.abs(Vector3.Dot(direction, cameraRight)) > .05 && (alive || actor.fallSign == null)) actor.aimSign = Vector3.Dot(direction, cameraRight) >= 0 ? 1 : -1;
      if (alive) actor.fallSign = null;
      else actor.fallSign ??= -(actor.aimSign || (actor.unit.side === 'red' ? -1 : 1));
      const stepping = actor.target && alive && ['idle', 'move', 'windup'].includes(presentation.action);
      actor.model.animate({ ...presentation, time: current.readOnly && !current.live ? replayTime : motionTime,
        action: stepping ? 'move' : presentation.action, speed: actor.unit.attackSpeed || 1,
        aimPitch: target ? clamp(Math.atan2(Vector3.Dot(direction, cameraUp), Math.max(.25, Math.abs(Vector3.Dot(direction, cameraRight)))), -.52, .52) : 0,
        jointMotion: !current.reducedAnimations, weaponHand: actor.unit.weaponHand, deathDirection: actor.fallSign,
        presentationSpeed, alive, role: presentation.role || actor.unit.role, isBoss: actor.unit.isBoss,
        aimSign: actor.aimSign || (actor.unit.side === 'red' ? -1 : 1), castRemaining: actor.unit.castRemaining });
      if (reserve && actor.unit.benchIndex === current.draggedBenchIndex) actor.model.meshes.forEach(mesh => { mesh.visibility *= .25; });
      // Costumes and headwear vary in height. Anchor bars to the
      // current posed top, rather than a cached height or a presumed foot origin.
      const bounds = modelVerticalBounds(actor.model);
      actor.modelHeight = bounds.height;
      actor.hud.position.copyFrom(displayPosition); actor.hud.position.y = bounds.top + .28;
      if (inspectedKey === actor.key) camera.target.copyFrom(actor.position).addInPlace(new Vector3(0, actor.standingHeight * 0.5, 0));
    }
    for (const effect of effects.values()) effect.update((effectTime - effect.event.time) * presentationSpeed);
    scene.render();
    if (callbacks.readoutCanvas) drawCombatReadouts(callbacks.readoutCanvas, camera, actors, current.events, effectTime, current.reducedAnimations);
    companion?.draw(activeDelta, current.reducedAnimations, !!inspectedKey);
    publishBenchLayout();
  };
  const pickAt = (clientX, clientY, predicate) => {
    if (!canvas || disposed) return null;
    const rect = canvas.getBoundingClientRect();
    if (clientX < rect.left || clientY < rect.top || clientX > rect.left + rect.width || clientY > rect.top + rect.height) return null;
    const { x, y } = canvasPickCoordinates(rect, engine.getRenderWidth(), engine.getRenderHeight(), engine.getHardwareScalingLevel(), clientX, clientY);
    return scene.pick(x, y, predicate, false, camera);
  };
  const moveTacticianAt = (clientX, clientY) => {
    if (!companion || inspectedKey) return;
    const floor = pickAt(clientX, clientY, mesh => mesh.metadata?.kind === 'hex' && mesh.isEnabled());
    if (floor?.hit) companion.move(floor.pickedPoint);
  };
  const pickUnitAt = (clientX, clientY) => {
    const pick = pickAt(clientX, clientY, mesh => mesh.metadata?.kind === 'unit' && mesh.isEnabled()
      && mesh.isVisible && mesh.isPickable && actors.get(mesh.metadata.uid)?.unit.alive !== false);
    return pick?.hit ? actors.get(pick.pickedMesh.metadata.uid)?.unit : null;
  };
  const pickCellAt = (clientX, clientY) => {
    const pick = pickAt(clientX, clientY, mesh => mesh.metadata?.kind === 'hex' && mesh.isPickable && mesh.isEnabled());
    return pick?.hit ? { ...pick.pickedMesh.metadata } : null;
  };
  const pickBenchAt = (clientX, clientY) => {
    if (boardView() !== 'campaign' || current.readOnly) return null;
    const overlay = canvas?.ownerDocument?.elementFromPoint?.(clientX, clientY)?.closest?.('[data-slot-location="bench"]');
    if (overlay && canvas?.parentElement?.contains(overlay)) {
      const index = Number(overlay.getAttribute('data-slot-index'));
      if (campaignBenchSlotPosition(index, benchCapacity())) return { kind: 'bench', zone: 'bench', side: 'blue', index };
    }
    const pick = pickAt(clientX, clientY, mesh => mesh.metadata?.kind === 'bench' && mesh.isPickable && mesh.isEnabled());
    return pick?.hit ? { ...pick.pickedMesh.metadata, zone: 'bench', side: 'blue' } : null;
  };
  const eventMesh = info => {
    if (!canvas || !Number.isFinite(info.event?.clientX) || !Number.isFinite(info.event?.clientY)) return info.pickInfo?.pickedMesh;
    const pick = pickAt(info.event.clientX, info.event.clientY, mesh => {
      if (!mesh.isPickable || !mesh.isEnabled() || !mesh.isVisible) return false;
      if (mesh.metadata?.kind === 'hex') return true;
      const actor = mesh.metadata?.kind === 'unit' && actors.get(mesh.metadata.uid);
      return actor && isAllowedCell(arenaCell(actor.unit.row, actor.unit.col)) && (boardView() !== 'blue' || actor.unit.side === 'blue');
    });
    return pick?.hit ? pick.pickedMesh : null;
  };
  const pointerObserver = scene.onPointerObservable.add(info => {
    if (current.readOnly || info.event?.button > 0) return;
    if (suppressTap) { suppressTap = false; return; }
    const picked = eventMesh(info);
    if (!picked) return;
    if (picked.metadata?.kind === 'unit') {
      const actor = actors.get(picked.metadata.uid);
      if (actor && isAllowedCell(arenaCell(actor.unit.row, actor.unit.col))) callbacks.onUnitClick?.(actor.unit);
    } else if (picked.metadata?.kind === 'hex') {
      const { side, row, col } = picked.metadata;
      callbacks.onCellClick?.(side, row, col);
    }
  }, PointerEventTypes.POINTERTAP);
  const setHoverCell = cell => {
    if (cell?.zone === 'bench' || cell?.kind === 'bench') {
      hoverHex.setEnabled(false); campaignDeck?.setState({ hoverIndex: cell.index }); return;
    }
    campaignDeck?.setState({ hoverIndex: null });
    if (!cell || current.readOnly || !isAllowedCell(cell) || (boardView() === 'blue' && cell.side !== 'blue')) { hoverHex.setEnabled(false); return; }
    const row = cell.globalRow ?? (cell.side === 'red' ? 3 - cell.row : 4 + cell.row);
    hoverHex.position.copyFrom(vector(hexToWorld(row, cell.col))); hoverHex.position.y = 0.18; hoverHex.setEnabled(true);
  };
  let drag = null;
  let suppressTap = false;
  const releaseCapture = pointerId => {
    try { if (canvas?.hasPointerCapture?.(pointerId)) canvas.releasePointerCapture(pointerId); } catch { /* The pointer may already have been canceled. */ }
  };
  const cancelDrag = () => {
    if (!drag) return;
    const canceled = drag;
    drag = null; canceled.actor.dragPosition = null;
    if (!canceled.actor.removed) canceled.actor.model.root.position.copyFrom(canceled.actor.position);
    setHoverCell(null); suppressTap = canceled.moving;
    releaseCapture(canceled.pointerId);
  };
  const cancelPointer = event => { if (drag && (event.pointerId === undefined || event.pointerId === drag.pointerId)) cancelDrag(); };
  const pointerHost = canvas?.ownerDocument?.defaultView || (canvas && typeof window !== 'undefined' ? window : null);
  canvas?.addEventListener('pointercancel', cancelPointer);
  canvas?.addEventListener('lostpointercapture', cancelPointer);
  pointerHost?.addEventListener('blur', cancelPointer);
  const dragObserver = scene.onPointerObservable.add(info => {
    if (current.readOnly || !callbacks.onUnitMove) return;
    const event = info.event;
    if (info.type === PointerEventTypes.POINTERDOWN && event.button === 0) {
      if (drag) return;
      // A browser swipe does not emit POINTERTAP. Never leave its suppression
      // flag armed for the next intentional click.
      suppressTap = false;
      const metadata = eventMesh(info)?.metadata;
      if (metadata?.kind === 'unit') {
        const actor = actors.get(metadata.uid);
        if (actor && isAllowedCell(arenaCell(actor.unit.row, actor.unit.col))) {
          drag = { actor, x: event.clientX, y: event.clientY, pointerId: event.pointerId ?? 0, moving: false, cell: null };
          try { canvas?.setPointerCapture?.(drag.pointerId); } catch { /* Synthetic/test pointers may not be capturable. */ }
        }
      }
    } else if (info.type === PointerEventTypes.POINTERMOVE && drag) {
      if ((event.pointerId ?? 0) !== drag.pointerId) return;
      if (!drag.moving && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 7) return;
      drag.moving = true;
      drag.cell = pickBenchAt(event.clientX, event.clientY) || pickCellAt(event.clientX, event.clientY);
      setHoverCell(drag.cell);
      drag.actor.dragPosition = drag.cell ? vector(drag.cell.zone === 'bench' ? campaignBenchSlotPosition(drag.cell.index, benchCapacity()) : hexToWorld(drag.cell.globalRow, drag.cell.col)) : null;
    } else if (info.type === PointerEventTypes.POINTERUP && drag) {
      if ((event.pointerId ?? 0) !== drag.pointerId) return;
      const finished = drag;
      const destination = finished.moving ? pickBenchAt(event.clientX, event.clientY) || pickCellAt(event.clientX, event.clientY) : null;
      drag = null; finished.actor.dragPosition = null; setHoverCell(null); releaseCapture(finished.pointerId);
      if (finished.moving) {
        suppressTap = true;
        if (destination?.zone === 'bench') callbacks.onUnitMove(finished.actor.unit, { zone: 'bench', side: 'blue', index: destination.index });
        else if (destination && (destination.globalRow !== finished.actor.unit.row || destination.col !== finished.actor.unit.col)) callbacks.onUnitMove(finished.actor.unit, { side: destination.side, row: destination.row, col: destination.col });
      }
    }
  }, PointerEventTypes.POINTERDOWN | PointerEventTypes.POINTERMOVE | PointerEventTypes.POINTERUP);
  resetCamera();
  return {
    scene, camera, update, render, resize, resetCamera, zoom, focusUnit, moveTacticianAt, dockTactician: () => companion?.dock(), pickUnitAt, pickCellAt, pickBenchAt, setHoverCell, getBenchLayout,
    getModelHeight: reference => {
      const actor = findActor(reference);
      if (!actor) return null;
      actor.modelHeight = getModelHeight(actor.model);
      return actor.modelHeight;
    },
    getActor: key => actors.get(key), get actorCount() { return actors.size; }, get disposed() { return disposed; },
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelDrag();
      canvas?.removeEventListener('wheel', onWheel);
      canvas?.removeEventListener('pointercancel', cancelPointer);
      canvas?.removeEventListener('lostpointercapture', cancelPointer);
      pointerHost?.removeEventListener('blur', cancelPointer);
      scene.onPointerObservable.remove(pointerObserver);
      scene.onPointerObservable.remove(dragObserver);
      camera.detachControl();
      for (const actor of actors.values()) disposeActor(actor);
      actors.clear();
      for (const effect of effects.values()) effect.dispose();
      effects.clear(); campaignDeck?.dispose(); callbacks.onBenchLayout?.([]); worldMaterials.release(); scene.dispose(); materials.clear();
    },
  };
}
