import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { Scene } from '@babylonjs/core/scene.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { UNIT_DATABASE } from '../data/units.js';
import { SHELTER_MODEL_CATALOG, getShelterModel } from '../threeD/modelCatalog.js';
import { createShelterCharacter as createCharacter, createIllustratedProfile } from '../threeD/characters.js';
import { CHARACTER_ATLAS_URL } from '../threeD/characterMaterials.js';

let engine, scene;
beforeEach(() => { engine = new NullEngine(); scene = new Scene(engine); });
afterEach(() => { scene.dispose(); engine.dispose(); });
const pose = character => character.root.getDescendants().map(part => ({ name: part.name, position: part.position.asArray(), rotation: part.rotation.asArray(), scaling: part.scaling.asArray() }));
// These geometric assertions document the explicitly selected legacy model option.
const createShelterCharacter = (target, options) => createCharacter(target, { ...options, characterStyle: 'procedural' });

describe('legacy procedural Shelter 3D model catalog', () => {
  it('keeps rounded illustrated surfaces facing outward for either input winding', () => {
    const contour = [[-0.4,0.3],[0.4,0.3],[0.4,-0.3],[-0.4,-0.3]];
    for (const points of [contour, contour.slice().reverse()]) {
      const mesh = createIllustratedProfile(scene, 'rounded-profile', points, 0.4, 0.06);
      const positions = mesh.getVerticesData('position'), normals = mesh.getVerticesData('normal');
      const front = [], back = [];
      for (let index = 0; index < positions.length; index += 3) {
        if (Math.abs(positions[index + 2] - 0.2) < 0.0001) front.push(normals[index + 2]);
        if (Math.abs(positions[index + 2] + 0.2) < 0.0001) back.push(normals[index + 2]);
      }
      expect(front.length).toBeGreaterThan(12);
      expect(front.every(value => value > 0.1)).toBe(true);
      expect(back.every(value => value < -0.1)).toBe(true);
      expect(new Set(positions.filter((_, index) => index % 3 === 0)).size).toBeGreaterThan(8);
      mesh.dispose();
    }
  });

  it('covers the entire roster with explicit costumes and specialized creature forms', () => {
    expect(Object.keys(SHELTER_MODEL_CATALOG).sort()).toEqual(Object.keys(UNIT_DATABASE).sort());
    for (const model of Object.values(SHELTER_MODEL_CATALOG)) {
      expect(model.shirt).toMatch(/^#[0-9a-f]{6}$/i);
      expect(model.accent).toMatch(/^#[0-9a-f]{6}$/i);
      expect(model.weapon).toBeTruthy();
    }
    expect(getShelterModel('sole-survivor')).toMatchObject({ body: 'vault', shirt: '#326fae', accent: '#e8c653' });
    expect(getShelterModel('danse').body).toBe('armor');
    expect(getShelterModel('preston').headwear).toBe('tricorn');
    expect(getShelterModel('dogmeat').kind).toBe('dog');
    expect(getShelterModel('robot-dog')).toMatchObject({ kind: 'dog', robot: true });
    expect(getShelterModel('deathclaw').kind).toBe('deathclaw');
    expect(() => getShelterModel('__proto__')).toThrow(/No Shelter/);
  });

  it('creates finite solid geometry for every roster entry without texture planes', () => {
    for (const unitId of Object.keys(UNIT_DATABASE)) {
      const character = createShelterCharacter(scene, { unitId, uid: `test-${unitId}` });
      expect(character.meshes.length).toBeGreaterThan(5);
      expect(character.meshes.length).toBeLessThan(65);
      for (const mesh of character.meshes) {
        const vertices = mesh.getVerticesData('position');
        expect(vertices.length).toBeGreaterThan(12);
        expect(vertices.every(Number.isFinite)).toBe(true);
        const coordinates=mesh.getVerticesData('uv');
        expect(coordinates?.length).toBe(vertices.length/3*2);
        expect(coordinates.every(Number.isFinite)).toBe(true);
        expect(mesh.metadata.solidCharacterGeometry).toBe(true);
        if (mesh.material.metadata.surface==='flat') expect(mesh.material.diffuseTexture).toBeNull();
        else expect(mesh.material.metadata.atlasUrl).toBe(CHARACTER_ATLAS_URL);
        expect(mesh.renderOutline).toBe(true);
      }
      character.meshes.forEach(mesh => mesh.computeWorldMatrix(true));
      const bounds = character.root.getHierarchyBoundingVectors(true);
      expect(bounds.min.y).toBeGreaterThan(-0.1);
      expect(bounds.max.y).toBeGreaterThan(1.3);
      expect(bounds.max.y).toBeLessThan(3);
      character.dispose();
      expect(scene.meshes).toHaveLength(0);
    }
  });
});

describe('deterministic articulated character poses and resource lifecycle', () => {
  it('resets all pose transforms when seeking backwards without changing board coordinates', () => {
    const character = createShelterCharacter(scene, { unitId: 'preston', stars: 3, uid: 'preston' });
    character.root.position.set(7, 0, -4); character.root.rotation.y = 1.2;
    character.animate({ time: 1.25, action: 'move', speed: 1.4 });
    const original = pose(character);
    character.animate({ time: 8, action: 'casting' });
    character.animate({ time: 12, action: 'death', alive: false });
    character.animate({ time: 1.25, action: 'move', speed: 1.4 });
    expect(pose(character)).toEqual(original);
    expect(character.root.position.asArray()).toEqual([7, 0, -4]);
    expect(character.root.rotation.y).toBe(1.2);
    for (const action of ['idle', 'ready', 'move', 'windup', 'attack', 'casting', 'ability', 'stunned', 'dodge', 'death', 'revive']) {
      character.animate({ time: 9.2, action, attackProgress: 0.6 });
      expect(pose(character).every(part => [...part.position, ...part.rotation, ...part.scaling].every(Number.isFinite))).toBe(true);
    }
    character.dispose();
  });

  it('shares materials across characters and disposes them only after the last user', () => {
    const first = createShelterCharacter(scene, { unitId: 'danse', uid: 'one' });
    const materialCount = scene.materials.length;
    const second = createShelterCharacter(scene, { unitId: 'danse', uid: 'two' });
    expect(scene.materials.length).toBe(materialCount);
    const material = second.meshes[0].material;
    first.setSelected(true);
    expect(first.meshes.some(mesh=>mesh.metadata.surface==='steel'&&mesh.outlineColor.toHexString()==='#EFC66D')).toBe(true);
    expect(first.meshes.filter(mesh=>mesh.parent===first.rig.head).every(mesh=>mesh.outlineColor.toHexString()==='#282328')).toBe(true);
    expect(second.meshes[0].outlineColor.toHexString()).toBe('#282328');
    first.dispose();
    expect(scene.materials.includes(material)).toBe(true);
    expect(second.meshes.every(mesh => !mesh.isDisposed())).toBe(true);
    second.dispose(); second.dispose();
    expect(scene.meshes).toHaveLength(0);
    expect(scene.materials).toHaveLength(0);
    expect(scene.transformNodes).toHaveLength(0);
  });

  it('keeps a full 16-unit battlefield below a practical merged-mesh budget', () => {
    const ids = ['preston', 'cait', 'maxson', 'danse', 'curie', 'dogmeat', 'deathclaw', 'shaun'];
    const characters = Array.from({ length: 16 }, (_, index) => createShelterCharacter(scene, { unitId: ids[index % ids.length], uid: String(index) }));
    expect(scene.meshes.length).toBeLessThan(800);
    characters.forEach(character => character.dispose());
    expect(scene.meshes).toHaveLength(0);
  });

  it('keeps ranged weapons aimed forward while the firing pose raises the arms', () => {
    const character = createShelterCharacter(scene, { unitId: 'maxson', uid: 'aim' });
    for (const action of ['idle', 'windup', 'attack', 'casting', 'move']) {
      character.animate({ time: 3.2, action, attackProgress: 0.6 });
      const forward = Vector3.TransformNormal(new Vector3(0, 0, 1), character.rig.weaponNode.computeWorldMatrix(true)).normalize();
      expect(Math.abs(forward.y)).toBeLessThan(0.15);
      expect(forward.z).toBeGreaterThan(0.9);
    }
    character.dispose();
  });

  it('uses sculpted solid profiles, shallow ink eyes and distinct armor silhouettes', () => {
    const vault=createShelterCharacter(scene,{unitId:'sole-survivor',uid:'illustrated'});
    const armor=createShelterCharacter(scene,{unitId:'danse',uid:'armor'});
    expect(vault.model.artPass).toBe(4);
    expect(vault.model.expression).toBe('cheerful');
    expect(armor.model.expression).toBe('stern');
    const surfaces=character=>new Set(character.meshes.map(mesh=>mesh.metadata.surface));
    expect(surfaces(vault).has('cloth')).toBe(true);
    expect(surfaces(vault).has('rubber')).toBe(true);
    expect(surfaces(armor).has('steel')).toBe(true);
    expect(vault.meshes.filter(mesh=>mesh.parent===vault.rig.head).every(mesh=>mesh.material.metadata.surface==='flat')).toBe(true);
    vault.meshes.forEach(mesh=>mesh.computeWorldMatrix(true));
    armor.meshes.forEach(mesh=>mesh.computeWorldMatrix(true));
    const vaultBounds=vault.root.getHierarchyBoundingVectors(true),armorBounds=armor.root.getHierarchyBoundingVectors(true);
    expect(vaultBounds.max.y).toBeGreaterThan(2.2);
    expect(armorBounds.max.x-armorBounds.min.x).toBeGreaterThan(vaultBounds.max.x-vaultBounds.min.x);
    vault.dispose();armor.dispose();
  });

  it('gives human figures a large readable head and fuller hands above rounded boots', () => {
    const character = createShelterCharacter(scene, { unitId: 'glory', uid: 'friendly-proportions' });
    character.meshes.forEach(mesh => mesh.computeWorldMatrix(true));
    const headBounds = character.rig.head.getHierarchyBoundingVectors(true);
    const totalBounds = character.root.getHierarchyBoundingVectors(true);
    expect((headBounds.max.x - headBounds.min.x) / (totalBounds.max.y - totalBounds.min.y)).toBeGreaterThan(0.37);
    const handMesh = character.meshes.find(mesh => mesh.parent === character.rig.elbows[0] && mesh.material.metadata.paletteColor === character.model.skin);
    const vertices = handMesh.getVerticesData('position');
    const hand = [], forearm = [];
    for (let index = 0; index < vertices.length; index += 3) {
      if (vertices[index + 1] < -0.23) hand.push(vertices[index]);
      else if (vertices[index + 1] > -0.17 && vertices[index + 1] < -0.06) forearm.push(vertices[index]);
    }
    expect(Math.max(...hand) - Math.min(...hand)).toBeGreaterThan((Math.max(...forearm) - Math.min(...forearm)) * 1.15);
    expect(character.meshes.every(mesh => mesh.metadata.artPass === 4)).toBe(true);
    character.dispose();
  });

  it('maintains visibly chibi proportions across every human costume without changing joint scales', () => {
    for (const model of Object.values(SHELTER_MODEL_CATALOG).filter(model => model.kind === 'human')) {
      const character = createShelterCharacter(scene, { unitId: model.unitId, uid: `chibi-${model.unitId}` });
      character.meshes.forEach(mesh => mesh.computeWorldMatrix(true));
      const head = character.rig.head.getHierarchyBoundingVectors(true), whole = character.root.getHierarchyBoundingVectors(true);
      const headFraction = (head.max.y - head.min.y) / (whole.max.y - whole.min.y);
      expect(headFraction, model.unitId).toBeGreaterThan(0.43);
      expect(headFraction, model.unitId).toBeLessThan(0.54);
      for (const joint of [...character.rig.arms, ...character.rig.legs, ...character.rig.elbows]) expect(joint.scaling.asArray()).toEqual([1, 1, 1]);
      character.dispose();
    }
  });

  it('keeps cute creature heads, chunky paws and distinctive horns as solid articulated geometry', () => {
    for (const unitId of ['dogmeat', 'robot-dog', 'deathclaw']) {
      const character = createShelterCharacter(scene, { unitId, uid: `chibi-${unitId}` });
      expect(character.rig.head.scaling.x).toBeGreaterThan(1.1);
      character.meshes.forEach(mesh => mesh.computeWorldMatrix(true));
      const whole = character.root.getHierarchyBoundingVectors(true);
      expect(whole.min.y).toBeGreaterThan(-0.1);
      expect(whole.max.y).toBeLessThan(2.3);
      expect(character.rig.legs.length).toBe(unitId === 'deathclaw' ? 2 : 4);
      character.animate({ time: 1.8, action: 'attack' });
      character.animate({ time: 0, action: 'idle' });
      expect(character.meshes.every(mesh => mesh.getVerticesData('normal').every(Number.isFinite))).toBe(true);
      character.dispose();
    }
  });
});
