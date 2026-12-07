import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { Scene } from '@babylonjs/core/scene.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { Ray } from '@babylonjs/core/Culling/ray.pure.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera.js';
import '@babylonjs/core/Culling/ray.js';
import { BASE } from '../baseUrl.js';
import { traceAlphaContours, buildCutoutVertexData, validateCutoutAsset, createIllustratedCutout } from '../threeD/illustratedCutout.js';

const resources = [];
afterEach(() => resources.splice(0).reverse().forEach(resource => resource.dispose()));
function scene() { const engine = new NullEngine(); resources.push(engine); const result = new Scene(engine); resources.push(result); return result; }
const rect = (x, y, w, h) => [[[x,y],[x+w,y],[x+w,y+h],[x,y+h]]];
function pixels(width, height, opaque) {
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) rgba[(y * width + x) * 4 + 3] = opaque(x, y) ? 255 : 0;
  return rgba;
}
function fixture() {
  return { url: `${BASE}/models/textures/piper-cutout-test.png`, width: 32, height: 48, bounds: [2,2,28,44], worldHeight: 2.2,
    parts: [
      { name: 'torso', pivot: [16,17], contours: rect(11,16,10,16) },
      { name: 'head', parent: 'torso', pivot: [16,16], contours: rect(10,2,12,14), z: .04 },
      { name: 'hat', parent: 'head', pivot: [16,4], contours: rect(8,2,16,3), z: .05 },
      { name: 'left-arm', parent: 'torso', pivot: [10,18], contours: rect(4,17,7,9), z: -.03 },
      { name: 'left-forearm', parent: 'left-arm', pivot: [7,25], contours: rect(4,25,6,8) },
      { name: 'right-arm', parent: 'torso', pivot: [22,18], contours: rect(21,17,7,9), z: .03 },
      { name: 'right-forearm', parent: 'right-arm', pivot: [25,25], contours: rect(23,25,5,8), z: .04 },
      { name: 'left-leg', parent: 'torso', pivot: [14,32], contours: rect(11,32,5,14) },
      { name: 'right-leg', parent: 'torso', pivot: [18,32], contours: rect(16,32,5,14) },
      { name: 'weapon', parent: 'right-forearm', pivot: [26,28], contours: rect(26,21,4,11), z: .07 },
    ] };
}
const textureFactory = vi.fn((_url, target) => new Texture(null, target));

describe('alpha-traced illustrated cutout geometry', () => {
  it('traces concavity, separate diagonal islands and interior holes in global pixel coordinates', () => {
    const rgba = pixels(9, 9, (x, y) => x >= 1 && x <= 7 && y >= 1 && y <= 7 && !(x >= 3 && x <= 5 && y >= 3 && y <= 5));
    const contours = traceAlphaContours(rgba, 9, 9);
    expect(contours).toHaveLength(2);
    expect(contours.flat()).toContainEqual([1, 1]);
    expect(contours.flat()).toContainEqual([8, 8]);
    const diagonal = traceAlphaContours(pixels(3, 3, (x, y) => x === y), 3, 3);
    expect(diagonal).toHaveLength(3);
    expect(diagonal.every(ring => ring.length === 4)).toBe(true);
    const clipped = traceAlphaContours(rgba, 9, 9, { rect: [1,1,2,3] });
    expect(clipped).toEqual(rect(1, 1, 2, 3));
  });

  it('ray-picks painted geometry and real thickness while leaving transparent holes unpickable', () => {
    const target = scene();
    const contours = traceAlphaContours(pixels(7, 7, (x, y) => !(x >= 2 && x <= 4 && y >= 2 && y <= 4)), 7, 7);
    const data = buildCutoutVertexData({ contours, width: 7, height: 7, pivot: [3.5,7], scale: 2.2 / 7, depth: .04 });
    const mesh = new Mesh('alpha-silhouette', target); data.applyToMesh(mesh); mesh.computeWorldMatrix(true);
    const bounds = mesh.getBoundingInfo().boundingBox;
    expect(bounds.maximumWorld.y).toBeCloseTo(2.2);
    expect(bounds.minimumWorld.y).toBeCloseTo(0);
    expect(bounds.maximumWorld.z - bounds.minimumWorld.z).toBeCloseTo(.04);
    expect(data.uvs.every(value => value >= 0 && value <= 1)).toBe(true);
    expect(data.normals.slice(0, 3)).toEqual([0, 0, 1]);
    // Source image X grows rightward, which is world -X when viewed from +Z.
    expect(data.positions[0]).toBeGreaterThan(data.positions[3]);
    expect(data.uvs[0]).toBeLessThan(data.uvs[2]);
    expect(target.pickWithRay(new Ray(new Vector3(0, 1.1, 1), new Vector3(0, 0, -1))).hit).toBe(false);
    expect(target.pickWithRay(new Ray(new Vector3(0, 2, 1), new Vector3(0, 0, -1))).pickedMesh).toBe(mesh);
    expect(target.pickWithRay(new Ray(new Vector3(2, 2, 0), new Vector3(-1, 0, 0))).pickedMesh).toBe(mesh);
  });

  it('rejects invalid contours, paths and cyclic part parents before allocating a character', () => {
    const asset = fixture(); asset.parts[0].parent = 'head';
    expect(() => validateCutoutAsset(asset)).toThrow(/acyclic/);
    expect(() => validateCutoutAsset({ ...fixture(), url: 'https://example.com/piper.png' })).toThrow(/local/);
    expect(() => validateCutoutAsset({ ...fixture(), url: `${BASE}/models/../piper.png` })).toThrow(/local/);
    expect(() => buildCutoutVertexData({ contours: rect(-1,0,2,2), width: 2, height: 2, pivot: [0,0] })).toThrow(/inside/);
    expect(() => traceAlphaContours(new Uint8Array(8), 2, 2)).toThrow(/RGBA/);
  });
});

describe('isolated illustrated character adapter', () => {
  it('returns synchronously with articulated meshes, native UVs and optional upright camera facing', () => {
    const target = scene();
    const character = createIllustratedCutout(target, { asset: fixture(), uid: 'pilot-a', cameraFacing: true, textureFactory });
    expect(character.then).toBeUndefined();
    expect(character.meshes).toHaveLength(10);
    expect(character.rig.visual.billboardMode).toBe(TransformNode.BILLBOARDMODE_Y);
    expect(character.root.metadata.cameraFacing).toBe(true);
    expect(character.rig.head.parent).toBe(character.rig.torso);
    expect(character.rig.parts.hat.parent).toBe(character.rig.head);
    for (const mesh of character.meshes) {
      expect(mesh.getTotalVertices()).toBeGreaterThan(8);
      expect(mesh.metadata.alphaTraced).toBe(true);
      expect(mesh.isPickable).toBe(true);
      expect(mesh.renderOutline).toBe(false);
      expect(mesh.getVerticesData('uv').every(value => value >= 0 && value <= 1)).toBe(true);
    }
    character.dispose();
  });

  it('preserves the image layout and foot origin before animation, with deterministic backward seeking', () => {
    const target = scene();
    const character = createIllustratedCutout(target, { asset: fixture(), uid: 'pilot-b', textureFactory });
    character.animate({ time: 0, action: 'idle' });
    character.root.computeWorldMatrix(true);
    character.meshes.forEach(mesh => mesh.computeWorldMatrix(true));
    const top = Math.max(...character.meshes.map(mesh => mesh.getBoundingInfo().boundingBox.maximumWorld.y));
    const bottom = Math.min(...character.meshes.map(mesh => mesh.getBoundingInfo().boundingBox.minimumWorld.y));
    expect(top).toBeCloseTo(2.2); expect(bottom).toBeCloseTo(0);
    character.root.position.set(2, 3, 4); character.root.rotation.y = .7;
    const pose = () => [character.rig.visual.position.asArray(), ...Object.values(character.rig.parts).map(node => node.rotation.asArray())];
    character.animate({ time: 2, action: 'walk', speed: 1.4 }); const first = pose();
    character.animate({ time: 5, action: 'casting' });
    character.animate({ time: 2, action: 'walk', speed: 1.4 });
    expect(pose()).toEqual(first);
    expect(character.root.position.asArray()).toEqual([2, 3, 4]); expect(character.root.rotation.y).toBe(.7);
    character.dispose();
  });

  it('keeps its painted +Z face toward the camera when upright billboarding ignores combat yaw', () => {
    const target = scene();
    const camera = new ArcRotateCamera('review-camera', Math.PI / 2, 1, 10, new Vector3(0, 1, 0), target);
    const character = createIllustratedCutout(target, { asset: fixture(), cameraFacing: true, textureFactory });
    character.root.rotation.y = 1.4;
    for (const alpha of [Math.PI / 2, .7, 2.4]) {
      camera.alpha = alpha; camera.getViewMatrix(true);
      character.rig.visual.computeWorldMatrix(true);
      const front = Vector3.TransformNormal(new Vector3(0, 0, 1), character.rig.visual.getWorldMatrix()).normalize();
      const toCamera = camera.position.subtract(camera.target); toCamera.y = 0; toCamera.normalize();
      expect(Vector3.Dot(front, toCamera)).toBeGreaterThan(.99);
    }
    character.dispose();
  });

  it('loads the actual Piper v6 sidecar with children before parents and finite animated geometry', () => {
    const target = scene();
    const source = JSON.parse(readFileSync('public/models/illustrated/piper-v6.json', 'utf8'));
    const png = readFileSync('public/models/illustrated/piper-v6.png');
    expect(png.readUInt32BE(16)).toBe(source.width); expect(png.readUInt32BE(20)).toBe(source.height);
    const character = createIllustratedCutout(target, { asset: { ...source, url: `${BASE}/${source.url}` }, uid: 'actual-piper', textureFactory });
    expect(character.meshes).toHaveLength(source.parts.length);
    expect(character.rig.parts.underlay.parent).toBe(character.rig.torso);
    expect(character.rig.armLeft).toBe(character.rig.parts['left-upperarm']);
    expect(character.rig.armRight).toBe(character.rig.parts['right-upperarm']);
    character.animate({ time: 0, action: 'idle' });
    character.meshes.forEach(mesh => mesh.computeWorldMatrix(true));
    expect(Math.max(...character.meshes.map(mesh => mesh.getBoundingInfo().boundingBox.maximumWorld.y))).toBeCloseTo(2.6);
    expect(Math.min(...character.meshes.map(mesh => mesh.getBoundingInfo().boundingBox.minimumWorld.y))).toBeCloseTo(0, 2);
    for (const action of ['walk', 'attack', 'casting', 'hit', 'death', 'idle']) {
      character.animate({ time: 1.2, action, alive: action !== 'death' });
      for (const mesh of character.meshes) {
        mesh.computeWorldMatrix(true);
        expect(mesh.getWorldMatrix().asArray().every(Number.isFinite)).toBe(true);
        expect(mesh.getVerticesData('uv').every(value => value >= 0 && value <= 1)).toBe(true);
      }
    }
    expect(character.meshes.reduce((sum, mesh) => sum + mesh.getTotalVertices(), 0)).toBeLessThan(100000);
    character.dispose();
  });

  it('shares one unlit RGBA texture, keeps selection independent, and releases resources after the last instance', () => {
    const target = scene(), loader = vi.fn((_url, localScene) => new Texture(null, localScene));
    const first = createIllustratedCutout(target, { asset: fixture(), uid: 'first', textureFactory: loader });
    const second = createIllustratedCutout(target, { asset: fixture(), uid: 'second', textureFactory: loader });
    expect(loader).toHaveBeenCalledTimes(1);
    const material = first.meshes[0].material, texture = material.diffuseTexture;
    expect(second.meshes[0].material).toBe(material);
    expect(material.emissiveTexture).toBeNull(); expect(texture.hasAlpha).toBe(true);
    expect(material.disableLighting).toBe(true); expect(material.emissiveColor.asArray()).toEqual([1, 1, 1]);
    expect(material.diffuseColor.asArray()).toEqual([0, 0, 0]); expect(material.ambientColor.asArray()).toEqual([0, 0, 0]);
    first.setSelected(true); expect(first.root.metadata.selected).toBe(true); expect(second.root.metadata.selected).toBe(false);
    const disposed = vi.fn(); texture.onDisposeObservable.add(disposed);
    first.dispose(); first.dispose(); expect(disposed).not.toHaveBeenCalled();
    expect(first.meshes.every(mesh => mesh.isDisposed())).toBe(true);
    second.dispose(); expect(disposed).toHaveBeenCalledOnce();
    expect(target.textures).not.toContain(texture);
  });

  it('cleans the shared texture on scene disposal even when an instance remains mounted', () => {
    const target = scene();
    const character = createIllustratedCutout(target, { asset: fixture(), textureFactory });
    const disposed = vi.fn(); character.meshes[0].material.diffuseTexture.onDisposeObservable.add(disposed);
    target.dispose(); expect(disposed).toHaveBeenCalledOnce();
    expect(() => character.dispose()).not.toThrow();
  });

  it('shares GPU geometry across actors while keeping rigs independent and recreates buffers after the last disposal', () => {
    const target = scene(), asset = fixture();
    const first = createIllustratedCutout(target, { asset, uid: 'geometry-first', textureFactory });
    const second = createIllustratedCutout(target, { asset, uid: 'geometry-second', textureFactory });
    const geometry = first.meshes[0].geometry;
    expect(second.meshes[0].geometry).toBe(geometry);
    expect(first.rig.head).not.toBe(second.rig.head);
    first.animate({ time: 1.7, action: 'casting' });
    expect(first.rig.armLeft.rotation.z).not.toBe(second.rig.armLeft.rotation.z);
    first.dispose(); expect(geometry.isDisposed()).toBe(false);
    second.dispose(); expect(geometry.isDisposed()).toBe(true);
    const later = createIllustratedCutout(target, { asset, uid: 'geometry-later', textureFactory });
    expect(later.meshes[0].geometry).not.toBe(geometry); expect(later.meshes[0].geometry.isDisposed()).toBe(false);
    expect(later.meshes[0].getTotalVertices()).toBeGreaterThan(8);
    later.dispose();
  });

  it('ignores a late texture completion after the final actor has been disposed', () => {
    const target = scene(); let callbacks;
    const character = createIllustratedCutout(target, { asset: fixture(), textureFactory: (_url, localScene, options) => { callbacks = options; return new Texture(null, localScene); } });
    character.dispose();
    expect(() => callbacks.onLoad()).not.toThrow();
    expect(() => callbacks.onError('missing', new Error('missing'))).not.toThrow();
  });

  it('bounds optional joint motion while keeping painted body bob and quadruped attack readable', () => {
    const target = scene(), asset = fixture();
    expect(() => validateCutoutAsset({ ...asset, motionScale: 0 })).toThrow(/motionScale/);
    expect(() => validateCutoutAsset({ ...asset, motionScale: 1.1 })).toThrow(/motionScale/);
    const normal = createIllustratedCutout(target, { asset, uid: 'normal-motion', textureFactory });
    const subtle = createIllustratedCutout(target, { asset: { ...asset, motionScale: .28 }, uid: 'subtle-motion', textureFactory });
    normal.animate({ time: 1, action: 'casting' }); subtle.animate({ time: 1, action: 'casting' });
    expect(subtle.rig.armLeft.rotation.z).toBeCloseTo(normal.rig.armLeft.rotation.z * .28);
    expect(subtle.rig.pose.position.y).toBe(normal.rig.pose.position.y);
    const quadruped = createIllustratedCutout(target, { asset: { ...asset, motionScale: .28, parts: asset.parts.filter(part => ['torso', 'head', 'hat', 'left-leg', 'right-leg'].includes(part.name)) }, unitId: 'dogmeat', uid: 'quadruped-motion', textureFactory });
    quadruped.animate({ time: 1, action: 'attack', attackAge: 0, attackMode: 'melee', weaponKind: 'bite' });
    expect(Math.abs(quadruped.rig.pose.position.x)).toBeGreaterThan(.2);
    expect(quadruped.root.position.asArray()).toEqual([0, 0, 0]);
    normal.dispose(); subtle.dispose(); quadruped.dispose();
  });

  it('keeps painted support limbs and cast seams fixed while raising the authored weapon arm', () => {
    const target = scene(), asset = fixture();
    expect(validateCutoutAsset(asset).motionStyle).toBe('articulated');
    expect(() => validateCutoutAsset({ ...asset, motionStyle: 'stretchy' })).toThrow(/motionStyle/);
    const character = createIllustratedCutout(target, { asset: { ...asset, motionScale: .28, motionStyle: 'painted-body' }, uid: 'painted-body', textureFactory });
    character.root.position.set(4, .16, -2); character.root.rotation.y = .9;
    const locked = Object.entries(character.rig.parts).filter(([name]) => !['torso', 'head', 'hat', 'weapon'].includes(name));
    const rest = locked.map(([name, node]) => [name, node.position.asArray()]);
    const meshCount = target.meshes.length;
    const body = () => [...character.rig.pose.position.asArray(), ...character.rig.pose.rotation.asArray()];
    character.animate({ time: 1.2, action: 'idle' }); const idle = body();
    character.animate({ time: 1.2, action: 'walk' }); const walk = body();
    character.animate({ time: 1.2, action: 'attack', attackAge: 0, attackMode: 'ranged', weaponKind: 'pistol' }); const attack = body();
    character.animate({ time: 1.2, action: 'casting' }); const cast = body();
    expect(walk).not.toEqual(idle); expect(attack).not.toEqual(walk); expect(cast).not.toEqual(attack);
    expect(attack[0]).toBeGreaterThan(.05); expect(Math.abs(walk[5])).toBeGreaterThan(.01);
    for (const action of ['walk', 'attack', 'casting', 'hit', 'stunned', 'dodge', 'death', 'revive']) {
      character.animate({ time: 2.1, action, alive: action !== 'death', attackProgress: .6, attackMode: 'ranged' });
      for (const [name, node] of locked) {
        const weaponLimb = node === character.rig.weaponArm || node.isDescendantOf(character.rig.weaponArm);
        if (action === 'attack' && weaponLimb) continue;
        expect(node.position.asArray(), `${name} ${action}`).toEqual(rest.find(([key]) => key === name)[1]);
        expect(node.rotation.asArray(), `${name} ${action}`).toEqual([0, 0, 0]);
      }
      if (action === 'attack') expect(character.rig.weaponArm.rotation.z).toBeLessThan(-.7);
      expect(character.root.position.asArray()).toEqual([4, .16, -2]); expect(character.root.rotation.y).toBe(.9);
      expect(target.meshes).toHaveLength(meshCount);
    }
    character.animate({ time: 1.2, action: 'walk' }); expect(body()).toEqual(walk);
    expect(character.root.metadata.motionStyle).toBe('painted-body'); character.dispose();
  });

  it('keeps Cross and Deathclaw support silhouettes fixed while articulating only the weapon arm', () => {
    const target = scene(), registry = JSON.parse(readFileSync('src/data/illustratedRoster.json', 'utf8'));
    for (const unitId of ['cross', 'deathclaw']) {
      const source = registry[unitId];
      const character = createIllustratedCutout(target, { asset: { ...source, url: `${BASE}/${source.url}`, motionStyle: 'painted-body' }, unitId, uid: `seams-${unitId}`, textureFactory });
      const limbNodes = Object.entries(character.rig.parts).filter(([name]) => /arm|leg|tail/.test(name));
      expect(limbNodes.length, unitId).toBeGreaterThan(1);
      for (const action of ['walk', 'attack', 'casting']) {
        character.animate({ time: 1.7, action, attackProgress: 0 });
        for (const [name, node] of limbNodes) {
          const weaponLimb = node === character.rig.weaponArm || node.isDescendantOf(character.rig.weaponArm);
          if (action === 'attack' && weaponLimb) continue;
          expect(node.rotation.asArray(), `${unitId} ${name} ${action}`).toEqual([0, 0, 0]);
        }
        if (action === 'attack') expect(Math.abs(character.rig.weaponArm.rotation.z), unitId).toBeGreaterThan(.7);
      }
      character.dispose();
    }
  });
});
