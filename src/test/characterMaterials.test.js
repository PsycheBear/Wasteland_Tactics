import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { Scene } from '@babylonjs/core/scene.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Logger } from '@babylonjs/core/Misc/logger.js';
import { acquireCharacterMaterials, characterAtlasRect, CHARACTER_ATLAS_LAYOUT, CHARACTER_ATLAS_SURFACES, CHARACTER_ATLAS_URL } from '../threeD/characterMaterials.js';

let engine, scene;
const priorLogs = Logger.LogLevels;
beforeEach(() => { Logger.LogLevels = 0; engine = new NullEngine(); scene = new Scene(engine); });
afterEach(() => { scene.dispose(); engine.dispose(); Logger.LogLevels = priorLogs; vi.restoreAllMocks(); });
const textureFactory = () => vi.fn((url, targetScene, options) => new Texture(url, targetScene, options));

describe('Generated character material atlas', () => {
  it('keeps flat faces and insignia untextured without loading the atlas', () => {
    const factory = textureFactory();
    const materials = acquireCharacterMaterials(scene, { textureFactory: factory });
    const skin = materials.material('#e9b583');
    const eyes = materials.material('#fff0d2', 'flat');
    expect(skin.diffuseTexture).toBeNull(); expect(eyes.diffuseTexture).toBeNull();
    expect(skin.diffuseColor.toHexString()).toBe('#E9B583');
    expect(factory).not.toHaveBeenCalled();
    materials.release();
  });

  it('shares one atlas GPU image across surface views and palette materials', () => {
    const factory = textureFactory();
    const first = acquireCharacterMaterials(scene, { textureFactory: factory });
    const second = acquireCharacterMaterials(scene, { textureFactory: factory });
    const blueCloth = first.material('#2866aa', 'cloth');
    const redCloth = second.material('#a74942', 'fabric');
    const steel = second.material('#8c9590', 'steel');
    expect(factory).toHaveBeenCalledOnce();
    expect(factory.mock.calls[0][0]).toBe(CHARACTER_ATLAS_URL);
    expect(first.material('#2866aa', 'fabric')).toBe(blueCloth);
    expect(blueCloth.diffuseTexture).toBe(redCloth.diffuseTexture);
    expect(steel.diffuseTexture).not.toBe(blueCloth.diffuseTexture);
    expect(steel.diffuseTexture.getInternalTexture()).toBe(blueCloth.diffuseTexture.getInternalTexture());
    const internal = steel.diffuseTexture.getInternalTexture();
    first.release();
    expect(steel.diffuseTexture.getInternalTexture()).toBe(internal);
    expect(scene.materials).toContain(steel);
    second.release(); second.release();
    expect(scene.materials).toHaveLength(0);
    expect(scene.textures).toHaveLength(0);
    expect(() => second.material('#ffffff', 'steel')).toThrow(/released/);
  });

  it('compensates neutral gray by surface median while preserving the warm palette hue', () => {
    const materials = acquireCharacterMaterials(scene, { textureFactory: textureFactory() });
    for (const role of Object.keys(CHARACTER_ATLAS_SURFACES)) {
      const palette = Color3.FromHexString('#2866aa');
      const material = materials.material('#2866aa', role);
      const median = CHARACTER_ATLAS_SURFACES[role].median;
      expect(material.diffuseColor.r * median).toBeCloseTo(palette.r);
      expect(material.diffuseColor.g * median).toBeCloseTo(palette.g);
      expect(material.diffuseColor.b * median).toBeCloseTo(palette.b);
      expect(material.emissiveColor.b).toBeCloseTo(palette.b * 0.22);
      expect(material.specularColor.equals(Color3.Black())).toBe(true);
    }
    materials.release();
  });

  it('keeps every UV corner inset inside the intended image tile', () => {
    const materials = acquireCharacterMaterials(scene, { textureFactory: textureFactory() });
    for (const [surface, { col, row }] of Object.entries(CHARACTER_ATLAS_SURFACES)) {
      const texture = materials.material('#8c9590', surface).diffuseTexture;
      const rect = characterAtlasRect(surface);
      expect(texture.invertY).toBe(false);
      expect(texture.uOffset).toBeGreaterThan(col / CHARACTER_ATLAS_LAYOUT.columns);
      expect(texture.vOffset).toBeGreaterThan(row / CHARACTER_ATLAS_LAYOUT.rows);
      expect(texture.uOffset + texture.uScale).toBeLessThan((col + 1) / CHARACTER_ATLAS_LAYOUT.columns);
      expect(texture.vOffset + texture.vScale).toBeLessThan((row + 1) / CHARACTER_ATLAS_LAYOUT.rows);
      // Babylon's shader multiplies mat3(detailMatrix) by vec3(uv, 1).
      const matrix = texture.getTextureMatrix().m;
      for (const u of [0, 1]) for (const v of [0, 1]) {
        const mappedU = matrix[0] * u + matrix[4] * v + matrix[8];
        const mappedV = matrix[1] * u + matrix[5] * v + matrix[9];
        expect(mappedU).toBeGreaterThan(col / 4); expect(mappedU).toBeLessThan((col + 1) / 4);
        expect(mappedV).toBeGreaterThan(row / 2); expect(mappedV).toBeLessThan((row + 1) / 2);
      }
      expect(rect.col).toBe(col); expect(rect.row).toBe(row);
    }
    materials.release();
  });

  it('retains readable flat colors until a pending atlas loads, and falls back if loading fails', () => {
    let callbacks;
    const factory = vi.fn((_url, targetScene, options) => { callbacks = options; return new Texture(null, targetScene, { invertY: false }); });
    const materials = acquireCharacterMaterials(scene, { textureFactory: factory });
    const cloth = materials.material('#2866aa', 'cloth');
    expect(cloth.diffuseTexture).toBeNull();
    expect(cloth.diffuseColor.toHexString()).toBe('#2866AA');
    callbacks.onError('missing local atlas');
    expect(materials.material('#8c9590', 'steel').diffuseTexture).toBeNull();
    expect(cloth.diffuseColor.toHexString()).toBe('#2866AA');
    expect(factory).toHaveBeenCalledOnce();
    materials.release();
    expect(scene.textures).toHaveLength(0);
  });

  it('separates identical colors on flat and textured surfaces while keeping illustrated hair flat', () => {
    const materials = acquireCharacterMaterials(scene, { textureFactory: textureFactory() });
    const flat = materials.material('#65452e', 'flat');
    const hair = materials.material('#65452e', 'hair');
    expect(flat).toBe(hair);
    expect(flat.diffuseTexture).toBeNull();
    expect(hair).not.toBe(materials.material('#65452e', 'fur'));
    expect(hair.diffuseTexture).toBeNull();
    expect(materials.material('#8c9590', 'painted-metal')).toBe(materials.material('#8c9590', 'paintedmetal'));
    materials.release();
  });

  it('uses the ordinary Babylon Texture API in NullEngine without network or canvas requests', () => {
    const xhr = vi.spyOn(XMLHttpRequest.prototype, 'open');
    const fetch = vi.spyOn(globalThis, 'fetch');
    const canvas = vi.spyOn(HTMLCanvasElement.prototype, 'getContext');
    const materials = acquireCharacterMaterials(scene);
    const cloth = materials.material('#2866aa', 'cloth');
    const steel = materials.material('#8c9590', 'steel');
    expect(cloth.diffuseTexture).toBeTruthy();
    expect(steel.diffuseTexture.getInternalTexture()).toBe(cloth.diffuseTexture.getInternalTexture());
    expect(xhr).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
    expect(canvas).not.toHaveBeenCalled();
    materials.release();
  });

  it('cleans the material cache on scene disposal even if character handles are still alive', () => {
    const materials = acquireCharacterMaterials(scene, { textureFactory: textureFactory() });
    materials.material('#2866aa', 'fabric');
    materials.material('#8c9590', 'steel');
    scene.dispose();
    expect(() => materials.material('#ffffff')).toThrow(/released/);
    expect(() => materials.release()).not.toThrow();
    expect(scene.textures).toHaveLength(0);
  });
});
