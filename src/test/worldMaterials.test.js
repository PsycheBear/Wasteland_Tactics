import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { Scene } from '@babylonjs/core/scene.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Logger } from '@babylonjs/core/Misc/logger.js';
import { acquireCharacterMaterials } from '../threeD/characterMaterials.js';
import { acquireWorldMaterials, WORLD_ATLAS_URL, WORLD_ATLAS_SURFACES, worldAtlasRect } from '../threeD/worldMaterials.js';

let engine, scene;
const priorLogs = Logger.LogLevels;
beforeEach(() => { Logger.LogLevels = 0; engine = new NullEngine(); scene = new Scene(engine); });
afterEach(() => { scene.dispose(); engine.dispose(); Logger.LogLevels = priorLogs; });

describe('Generated world surface materials', () => {
  it('loads the shipped 4×2 PNG and maps every surface to its intended inset tile', () => {
    const bytes = readFileSync('public/models/textures/wasteland-world-atlas-v3.png');
    expect(bytes.readUInt32BE(16)).toBe(1774); expect(bytes.readUInt32BE(20)).toBe(887);
    const world = acquireWorldMaterials(scene);
    const images = new Set();
    for (const [surface, cell] of Object.entries(WORLD_ATLAS_SURFACES)) {
      const material = world.material('#927449', surface);
      const texture = material.diffuseTexture;
      expect(texture.metadata.atlasUrl).toBe(WORLD_ATLAS_URL);
      expect(texture.metadata).toMatchObject({ col: cell.col, row: cell.row });
      const rect = worldAtlasRect(surface);
      expect(rect.uOffset).toBeGreaterThan(cell.col / 4);
      expect(rect.vOffset + rect.vScale).toBeLessThan((cell.row + 1) / 2);
      images.add(texture.getInternalTexture());
    }
    expect(images.size).toBe(1);
    world.release();
    expect(scene.textures).toHaveLength(0);
  });

  it('retains the warm environment palette instead of multiplying it by gray', () => {
    const world = acquireWorldMaterials(scene);
    const base = Color3.FromHexString('#b49b6b');
    for (const [surface, cell] of Object.entries(WORLD_ATLAS_SURFACES)) {
      const material = world.material('#b49b6b', surface);
      expect(material.diffuseColor.r * cell.median).toBeCloseTo(base.r);
      expect(material.diffuseColor.g * cell.median).toBeCloseTo(base.g);
      expect(material.diffuseColor.b * cell.median).toBeCloseTo(base.b);
      expect(material.emissiveColor.equals(Color3.Black())).toBe(true);
    }
    world.release();
  });

  it('keeps character and environment atlas lifetimes independent in the same scene', () => {
    const world = acquireWorldMaterials(scene);
    const characters = acquireCharacterMaterials(scene);
    const ground = world.material('#b49b6b', 'sand');
    const cloth = characters.material('#2866aa', 'fabric');
    expect(ground.diffuseTexture.getInternalTexture()).not.toBe(cloth.diffuseTexture.getInternalTexture());
    const image = ground.diffuseTexture.getInternalTexture();
    characters.release();
    expect(ground.diffuseTexture.getInternalTexture()).toBe(image);
    expect(scene.materials).toContain(ground);
    const moreWorld = acquireWorldMaterials(scene);
    expect(moreWorld.material('#b49b6b', 'sand')).toBe(ground);
    world.release(); moreWorld.release();
    expect(scene.materials).toHaveLength(0); expect(scene.textures).toHaveLength(0);
  });
});
