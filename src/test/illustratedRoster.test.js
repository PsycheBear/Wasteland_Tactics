import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { Scene } from '@babylonjs/core/scene.js';
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { BASE } from '../baseUrl.js';
import { UNIT_DATABASE } from '../data/units.js';
import roster from '../data/illustratedRoster.json';
import { SHELTER_MODEL_CATALOG } from '../threeD/modelCatalog.js';
import { createShelterCharacter } from '../threeD/characters.js';
import { ILLUSTRATED_ROSTER_IDS, getIllustratedRosterAsset, hasIllustratedRosterAsset } from '../threeD/illustratedRoster.js';
import { createArenaScene } from '../threeD/createArenaScene.js';
import { HEX_RADIUS } from '../threeD/hex3D.js';

let engine, scene;
beforeEach(() => {
  engine = new NullEngine({ renderWidth: 688, renderHeight: 300 }); scene = new Scene(engine);
  new ArcRotateCamera('front-camera', Math.PI / 2, 1, 12, new Vector3(0, 1, 0), scene).getViewMatrix(true);
});
afterEach(() => { scene.dispose(); engine.dispose(); });
const pose = character => Object.values(character.rig.parts).map(node => [...node.position.asArray(), ...node.rotation.asArray()]);

describe('approved painted roster default', () => {
  it('registers a distinct complete local illustrated asset for every playable unit', () => {
    expect([...ILLUSTRATED_ROSTER_IDS].sort()).toEqual(Object.keys(UNIT_DATABASE).sort());
    expect(new Set(Object.values(roster).map(asset => `${asset.url}:${asset.bounds.join(',')}`)).size).toBe(Object.keys(UNIT_DATABASE).length);
    for (const unitId of Object.keys(UNIT_DATABASE)) {
      expect(hasIllustratedRosterAsset(unitId), unitId).toBe(true);
      const asset = getIllustratedRosterAsset(unitId);
      expect(asset).toBe(getIllustratedRosterAsset(unitId));
      expect(asset.url).toBe(`${BASE}/${roster[unitId].url}`);
      const image = readFileSync(`public/${roster[unitId].url}`);
      expect(image.subarray(1, 4).toString(), unitId).toBe('PNG');
      expect(image.readUInt32BE(16), unitId).toBe(asset.width); expect(image.readUInt32BE(20), unitId).toBe(asset.height);
      expect(image[25], `${unitId} RGBA`).toBe(6);
    }
    expect(hasIllustratedRosterAsset('__proto__')).toBe(false);
    expect(() => getIllustratedRosterAsset('__proto__')).toThrow(/unknown/);
  });

  it('defaults every identity to camera-facing painted geometry with readable hats at all star scales', () => {
    for (const unitId of Object.keys(UNIT_DATABASE)) for (const stars of [1, 3]) {
      const character = createShelterCharacter(scene, { unitId, uid: `${unitId}-${stars}`, stars, side: 'red' });
      expect(character.source, unitId).toBe('illustrated-cutout');
      expect(character.procedural).not.toBe(true);
      expect(character.root.metadata).toMatchObject({ unitId, stars, side: 'red', characterStyle: 'painted', cameraFacing: true });
      expect(character.meshes.length).toBeLessThanOrEqual(24);
      character.animate({ time: 0, action: 'ready' }); character.meshes.forEach(mesh => mesh.computeWorldMatrix(true));
      const bounds = character.root.getHierarchyBoundingVectors(true);
      expect(bounds.min.y, unitId).toBeGreaterThan(-.025);
      expect(bounds.max.y, unitId).toBeLessThan(3.5);
      for (const mesh of character.meshes) {
        expect(mesh.metadata.alphaTraced, unitId).toBe(true);
        expect(mesh.material.disableLighting).toBe(true); expect(mesh.material.emissiveTexture).toBeNull();
        expect(mesh.getVerticesData('uv').every(value => value >= 0 && value <= 1), unitId).toBe(true);
      }
      if (SHELTER_MODEL_CATALOG[unitId].kind === 'human') {
        expect(character.rig.head, unitId).toBeTruthy();
        const head = character.rig.head.getHierarchyBoundingVectors(true);
        expect(head.max.x - head.min.x, `${unitId} hat clearance ${stars}★`).toBeLessThan(Math.sqrt(3) * HEX_RADIUS - .02);
      }
      character.dispose();
    }
    expect(scene.meshes).toHaveLength(0);
  });

  it('keeps all roster poses seekable and independent of authoritative board transforms', () => {
    for (const unitId of Object.keys(UNIT_DATABASE)) {
      const character = createShelterCharacter(scene, { unitId, uid: `poses-${unitId}`, stars: 3 });
      character.root.position.set(2, .16, -3); character.root.rotation.y = .7;
      character.animate({ time: 1.4, action: 'walk', speed: 1.2 }); const original = pose(character);
      for (const action of ['windup', 'attack', 'casting', 'hit', 'stunned', 'dodge', 'death', 'revive']) {
        character.animate({ time: 5.2, action, alive: action !== 'death', attackProgress: .65 });
        expect(pose(character).flat().every(Number.isFinite), `${unitId} ${action}`).toBe(true);
      }
      character.animate({ time: 1.4, action: 'walk', speed: 1.2 }); expect(pose(character), unitId).toEqual(original);
      expect(character.root.position.asArray()).toEqual([2, .16, -3]); expect(character.root.rotation.y).toBe(.7);
      character.dispose();
    }
  });

  it('keeps legacy procedural models and the sculpted Piper pilot behind explicit options', () => {
    const legacy = createShelterCharacter(scene, { unitId: 'danse', characterStyle: 'procedural' });
    expect(legacy.procedural).toBe(true); expect(legacy.source).not.toBe('illustrated-cutout');
    const pilot = createShelterCharacter(scene, { unitId: 'piper', characterStyle: 'illustrated-3d' });
    expect(pilot.model.characterStyle).toBe('illustrated-3d');
    legacy.dispose(); pilot.dispose();
  });

  it('keeps a sixteen-unit scene within its mesh budget and preserves equipped stats through selection and movement', () => {
    const arena = createArenaScene(engine);
    try {
      const ids = ['danse', 'glory', 'preston', 'piper', 'curie', 'cait', 'nick', 'maxson'];
      const units = Array.from({ length: 16 }, (_, index) => ({ id: ids[index % ids.length], uid: `painted-${index}`, side: index < 8 ? 'blue' : 'red', row: Math.floor(index / 7) + 4, col: index % 7,
        stars: 3, hp: 900, maxHp: 1000, ap: 20, apMax: 100, items: ['power_armor'], alive: true, action: 'ready' }));
      // Use legal global rows on both sides; visual identity stays independent of instance IDs.
      units.forEach((unit, index) => { unit.row = index < 8 ? 4 + Math.floor(index / 7) : 3 - Math.floor((index - 8) / 7); });
      arena.update({ units, selection: { side: 'blue', id: units[0].uid } }); arena.render(0);
      expect(arena.actorCount).toBe(16); expect(arena.scene.meshes.length).toBeLessThanOrEqual(400);
      const first = arena.getActor(units[0].uid), model = first.model;
      expect(model.root.metadata.selected).toBe(true); expect(first.health.fill.scaling.x).toBe(.9);
      const updated = units.map((unit, index) => index === 0 ? { ...unit, row: 7, col: 6, hp: 600, maxHp: 1200, items: ['power_armor', 'stimpak'] } : unit);
      arena.update({ units: updated, selection: null }); arena.render(0);
      expect(first.model).toBe(model); expect(first.unit.items).toEqual(['power_armor', 'stimpak']);
      expect(first.health.fill.scaling.x).toBe(.5); expect(model.root.metadata.selected).toBe(false);
      expect(units[0].hp).toBe(900); expect(units[0].items).toEqual(['power_armor']);
    } finally { arena.dispose(); }
  });
});
