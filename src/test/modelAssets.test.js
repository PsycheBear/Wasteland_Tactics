import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { Scene } from '@babylonjs/core/scene.js';
import { AssetContainer } from '@babylonjs/core/assetContainer.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import { Skeleton } from '@babylonjs/core/Bones/skeleton.js';
import { Bone } from '@babylonjs/core/Bones/bone.js';
import { Matrix } from '@babylonjs/core/Maths/math.vector.js';
import { Animation } from '@babylonjs/core/Animations/animation.js';
import { AnimationGroup } from '@babylonjs/core/Animations/animationGroup.js';
import { Logger } from '@babylonjs/core/Misc/logger.js';
import { MODEL_ROOT, MODEL_ASSETS, createModelCharacter, registerModelAssets, resolveLocalModelUrl, resolveLocalModelResource, validateModelAsset, modelAnimationFrame } from '../threeD/modelAssets.js';

const { loadContainer } = vi.hoisted(() => ({ loadContainer: vi.fn() }));
vi.mock('@babylonjs/core/Loading/sceneLoader.js', async importOriginal => ({ ...await importOriginal(), LoadAssetContainerAsync: loadContainer }));
let engine;
let scene;
const priorLogs = Logger.LogLevels;

beforeEach(() => { Logger.LogLevels = 0; registerModelAssets({}); loadContainer.mockReset(); });
afterEach(() => { scene?.dispose(); engine?.dispose(); scene = null; engine = null; Logger.LogLevels = priorLogs; });
function makeScene() { engine = new NullEngine({ renderWidth: 32, renderHeight: 32, textureSize: 32 }); scene = new Scene(engine); return scene; }

function sourceContainer(targetScene) {
  const container = new AssetContainer(targetScene);
  const sourceRoot = new TransformNode('rig-root', targetScene);
  const body = CreateBox('body', { width: 1, height: 2, depth: 0.5 }, targetScene);
  body.parent = sourceRoot; body.position.y = 1;
  const skeleton = new Skeleton('skeleton', 'skeleton', targetScene);
  new Bone('hip', skeleton, null, Matrix.Identity());
  body.skeleton = skeleton;
  const groups = [];
  for (const [name, property, end] of [['Idle', 'rotation.z', 0.1], ['Walk', 'rotation.x', 0.5], ['Strike', 'rotation.z', 1.2]]) {
    const animation = new Animation(`${name}-pose`, property, 30, Animation.ANIMATIONTYPE_FLOAT, Animation.ANIMATIONLOOPMODE_CYCLE);
    animation.setKeys([{ frame: 0, value: 0 }, { frame: 60, value: end }]);
    const group = new AnimationGroup(name, targetScene); group.addTargetedAnimation(animation, body); groups.push(group);
  }
  container.meshes = [body]; container.transformNodes = [sourceRoot]; container.skeletons = [skeleton]; container.animationGroups = groups;
  container.removeAllFromScene();
  return { container, body, skeleton };
}

function embeddedGlb() {
  // One triangle, with an animated quaternion; all binary data lives in the GLB BIN chunk.
  const binary = new Uint8Array(76);
  new Float32Array(binary.buffer, 0, 9).set([0, 0, 0, 1, 0, 0, 0, 2, 0]);
  new Float32Array(binary.buffer, 36, 2).set([0, 1]);
  new Float32Array(binary.buffer, 44, 8).set([0, 0, 0, 1, 0, Math.SQRT1_2, 0, Math.SQRT1_2]);
  const json = JSON.stringify({ asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ name: 'body', mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }], buffers: [{ byteLength: binary.byteLength }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 36 }, { buffer: 0, byteOffset: 36, byteLength: 8 }, { buffer: 0, byteOffset: 44, byteLength: 32 }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 2, 0] },
      { bufferView: 1, componentType: 5126, count: 2, type: 'SCALAR', min: [0], max: [1] }, { bufferView: 2, componentType: 5126, count: 2, type: 'VEC4' }],
    animations: [{ name: 'Idle', samplers: [{ input: 1, output: 2, interpolation: 'LINEAR' }], channels: [{ sampler: 0, target: { node: 0, path: 'rotation' } }] }],
  });
  const bytes = new TextEncoder().encode(json);
  const jsonLength = Math.ceil(bytes.length / 4) * 4;
  const result = new Uint8Array(12 + 8 + jsonLength + 8 + binary.byteLength);
  const view = new DataView(result.buffer);
  view.setUint32(0, 0x46546c67, true); view.setUint32(4, 2, true); view.setUint32(8, result.byteLength, true);
  view.setUint32(12, jsonLength, true); view.setUint32(16, 0x4e4f534a, true);
  result.fill(32, 20, 20 + jsonLength); result.set(bytes, 20);
  view.setUint32(20 + jsonLength, binary.byteLength, true); view.setUint32(24 + jsonLength, 0x004e4942, true);
  result.set(binary, 28 + jsonLength);
  return result;
}

describe('Local model manifest', () => {
  it('normalizes public model paths and validates animation mappings', () => {
    expect(resolveLocalModelUrl('models/brotherhood/danse.glb')).toBe(`${MODEL_ROOT}brotherhood/danse.glb`);
    expect(validateModelAsset({ url: 'models/danse.glb', animationMap: { idle: 'Rest', attack: 'Shoot' }, forwardAxis: '-Z' })).toMatchObject({ scale: 1, height: 2.1, forwardAxis: '-Z', animationMap: { idle: 'Rest', attack: 'Shoot' } });
  });

  it.each(['https://example.com/unit.glb', '//example.com/unit.glb', 'models/../outside.glb', 'models/%2e%2e/unit.glb', 'models/unit.glb?external=x', 'models/unit.glb#part', 'models/unit.gltf', 'models\\unit.glb'])('rejects nonlocal or ambiguous asset path %s', url => {
    expect(() => resolveLocalModelUrl(url)).toThrow();
  });

  it('leaves the previous manifest intact after an invalid replacement', () => {
    registerModelAssets({ danse: { url: 'models/danse.glb' } });
    expect(() => registerModelAssets({ danse: { url: 'https://example.com/model.glb' } })).toThrow();
    expect(MODEL_ASSETS.danse.url).toBe(`${MODEL_ROOT}danse.glb`);
    expect(() => registerModelAssets({ unknown: { url: 'models/unit.glb' } })).toThrow();
  });

  it('constrains model subresources as well as the top-level GLB', () => {
    expect(resolveLocalModelResource(`${MODEL_ROOT}textures/armor.png`)).toBe(`${MODEL_ROOT}textures/armor.png`);
    expect(resolveLocalModelResource('data:image/png;base64,aGVsbG8=')).toContain('data:image/png');
    expect(() => resolveLocalModelResource('https://example.com/remote.png')).toThrow();
    expect(() => resolveLocalModelResource(`${MODEL_ROOT}../secret.bin`)).toThrow();
    expect(() => resolveLocalModelResource('data:image/svg+xml;base64,aGVsbG8=')).toThrow();
  });
});

describe('Imported character lifecycle and replay seeking', () => {
  it('parses a real embedded GLB through the installed loader and deterministically seeks its imported animation', async () => {
    makeScene();
    const actualLoader = await vi.importActual('@babylonjs/core/Loading/sceneLoader.js');
    loadContainer.mockImplementation((_url, targetScene, options) => actualLoader.LoadAssetContainerAsync(embeddedGlb(), targetScene, { ...options, name: 'embedded.glb', rootUrl: MODEL_ROOT }));
    registerModelAssets({ danse: { url: 'models/embedded.glb', animationMap: { idle: 'Idle' } } });
    const character = await createModelCharacter(scene, { unitId: 'danse', uid: 'real-import' });
    expect(character).toBeTruthy();
    expect(character.meshes.length).toBeGreaterThan(0);
    expect(character.animationGroups).toHaveLength(1);
    const target = character.animationGroups[0].targetedAnimations[0].target;
    character.animate({ time: 0.5, action: 'idle' });
    const halfway = target.rotationQuaternion.y;
    expect(Math.abs(halfway)).toBeGreaterThan(0.1);
    character.animate({ time: 0, action: 'idle' });
    expect(target.rotationQuaternion.y).toBeCloseTo(0);
    character.animate({ time: 0.5, action: 'idle' });
    expect(target.rotationQuaternion.y).toBeCloseTo(halfway);
    character.dispose();
  });

  it('does not load packages or assets when a unit has no override', async () => {
    makeScene();
    expect(await createModelCharacter(scene, { unitId: 'danse' })).toBeNull();
    expect(loadContainer).not.toHaveBeenCalled();
  });

  it('loads one cached source while cloning independent skeletons and animation targets for each actor', async () => {
    makeScene();
    const source = sourceContainer(scene);
    loadContainer.mockResolvedValue(source.container);
    registerModelAssets({ danse: { url: 'models/danse.glb', animationMap: { idle: 'Idle', walk: 'Walk', attack: 'Strike' } } });
    const [first, second] = await Promise.all([
      createModelCharacter(scene, { unitId: 'danse', uid: 'first', side: 'blue' }),
      createModelCharacter(scene, { unitId: 'danse', uid: 'second', side: 'red' }),
    ]);
    expect(first).toBeTruthy(); expect(second).toBeTruthy();
    expect(loadContainer).toHaveBeenCalledOnce();
    expect(first.skeletons[0]).not.toBe(second.skeletons[0]);
    expect(first.skeletons[0]).not.toBe(source.skeleton);
    expect(first.animationGroups[0]).not.toBe(second.animationGroups[0]);
    expect(first.animationGroups[0].targetedAnimations[0].target).not.toBe(second.animationGroups[0].targetedAnimations[0].target);
    first.animate({ time: 5, action: 'attack', attackProgress: 0.75 });
    second.animate({ time: 5, action: 'attack', attackProgress: 0.2 });
    expect(first.meshes[0].rotation.z).toBeCloseTo(0.9);
    expect(second.meshes[0].rotation.z).toBeCloseTo(0.24);
    first.root.position.x = 3; first.root.rotation.y = 1.5;
    first.animate({ time: 0.1, action: 'attack', attackProgress: 0.1 });
    first.animate({ time: 5, action: 'attack', attackProgress: 0.75 });
    expect(first.meshes[0].rotation.z).toBeCloseTo(0.9);
    expect(first.root.position.x).toBe(3); expect(first.root.rotation.y).toBe(1.5);
    first.setSelected(true);
    expect(first.root.metadata.selected).toBe(true);
    expect(second.root.metadata.selected).toBe(false);
    first.dispose(); first.dispose();
    expect(source.body.isDisposed()).toBe(false);
    expect(second.root.isDisposed()).toBe(false);
    second.animate({ time: 2, action: 'move' });
    second.dispose();
    expect(source.body.isDisposed()).toBe(false);
  });

  it('keeps failed overrides cached and lets the coordinator retain its procedural fallback', async () => {
    makeScene();
    registerModelAssets({ danse: { url: 'models/missing.glb' } });
    loadContainer.mockRejectedValue(new Error('File missing'));
    expect(await createModelCharacter(scene, { unitId: 'danse' })).toBeNull();
    expect(await createModelCharacter(scene, { unitId: 'danse' })).toBeNull();
    expect(loadContainer).toHaveBeenCalledOnce();
  });

  it('disposes sources that arrive after their scene has been destroyed', async () => {
    makeScene();
    registerModelAssets({ danse: { url: 'models/late.glb' } });
    let resolve;
    loadContainer.mockImplementation(() => new Promise(done => { resolve = done; }));
    const pending = createModelCharacter(scene, { unitId: 'danse' });
    await vi.waitFor(() => expect(loadContainer).toHaveBeenCalledOnce());
    scene.dispose();
    const late = { dispose: vi.fn() }; resolve(late);
    expect(await pending).toBeNull();
    expect(late.dispose).toHaveBeenCalledOnce();
  });

  it('starts a fresh cache for each scene and releases cached sources with scene disposal', async () => {
    makeScene();
    const firstSource = sourceContainer(scene);
    loadContainer.mockResolvedValue(firstSource.container);
    registerModelAssets({ danse: { url: 'models/danse.glb' } });
    const character = await createModelCharacter(scene, { unitId: 'danse' });
    expect(character).toBeTruthy();
    character.dispose(); scene.dispose();
    expect(firstSource.body.isDisposed()).toBe(true);
    scene = new Scene(engine);
    const nextSource = sourceContainer(scene);
    loadContainer.mockResolvedValue(nextSource.container);
    const next = await createModelCharacter(scene, { unitId: 'danse' });
    expect(loadContainer).toHaveBeenCalledTimes(2);
    next.dispose();
  });

  it('disables external decoder extensions and guards any referenced texture URL', async () => {
    makeScene();
    loadContainer.mockResolvedValue(sourceContainer(scene).container);
    registerModelAssets({ danse: { url: 'models/danse.glb' } });
    const character = await createModelCharacter(scene, { unitId: 'danse' });
    const options = loadContainer.mock.calls[0][2].pluginOptions.gltf;
    expect(options.animationStartMode).toBe(0);
    expect(options.extensionOptions.KHR_draco_mesh_compression.enabled).toBe(false);
    await expect(options.preprocessUrlAsync('https://example.com/texture.png')).rejects.toThrow();
    character.dispose();
  });

  it('calculates clip frames from supplied action progress and replay time', () => {
    const group = { from: 10, to: 70, targetedAnimations: [{ animation: { framePerSecond: 30 } }] };
    expect(modelAnimationFrame(group, 'attack', { attackProgress: 0.5 })).toBe(40);
    expect(modelAnimationFrame(group, 'cast', { castRemaining: 0.5 })).toBe(55);
    expect(modelAnimationFrame(group, 'death', { alive: false })).toBe(70);
    expect(modelAnimationFrame(group, 'walk', { time: 0.5 })).toBe(25);
    expect(modelAnimationFrame(group, 'walk', { time: 2.5 })).toBe(25);
  });
});
