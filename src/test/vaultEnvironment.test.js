import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { Scene } from '@babylonjs/core/scene.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import { buildVaultEnvironment, VAULT_WALL_SIZE, VAULT_WALL_URL } from '../threeD/vaultEnvironment.js';
import { hexToWorld, HEX_RADIUS } from '../threeD/hex3D.js';

const resources = [];
afterEach(() => resources.splice(0).reverse().forEach(resource => resource.dispose()));

function room() {
  const engine = new NullEngine(); resources.push(engine);
  const scene = new Scene(engine); resources.push(scene);
  const materials = new Map();
  const material = (name, _color, _options) => {
    if (!materials.has(name)) materials.set(name, new StandardMaterial(name, scene));
    return materials.get(name);
  };
  const decorate = (mesh, mat) => { mesh.material = mat; mesh.isPickable = false; return mesh; };
  const box = (name, x, y, z, width, height, depth, mat) => {
    const mesh = CreateBox(name, { width, height, depth }, scene);
    mesh.position.set(x, y, z); return decorate(mesh, mat);
  };
  return { engine, scene, ...buildVaultEnvironment(scene, { material, box, decorate }) };
}

describe('Vault training room environment', () => {
  it('keeps the complete generated wall at its native aspect ratio and facing the player', () => {
    const { wall } = room();
    const source = readFileSync('public/images/environments/vault-training-wall-v4.png');
    expect(source.subarray(1, 4).toString()).toBe('PNG');
    const sourceAspect = source.readUInt32BE(16) / source.readUInt32BE(20);
    expect(VAULT_WALL_SIZE.width / VAULT_WALL_SIZE.height).toBeCloseTo(sourceAspect, 8);
    expect(wall.material.emissiveTexture.url).toBe(VAULT_WALL_URL);
    expect(wall.material.disableLighting).toBe(true);
    expect(wall.material.emissiveColor.asArray()).toEqual([0, 0, 0]);
    wall.computeWorldMatrix(true);
    const normal = Vector3.TransformNormal(Vector3.FromArray(wall.getVerticesData('normal')), wall.getWorldMatrix());
    expect(normal.z).toBeGreaterThan(.99);
    expect(wall.rotation.y).toBe(Math.PI);
    expect(wall.position.z).toBeLessThan(-6);
    const bounds = wall.getBoundingInfo().boundingBox;
    expect(bounds.minimumWorld.y).toBeCloseTo(.15);
  });

  it('keeps every raised structure and workstation outside all 56 hex caps', () => {
    const { scene, floor } = room();
    const centers = Array.from({ length: 56 }, (_, index) => hexToWorld(Math.floor(index / 7), index % 7));
    const minX = Math.min(...centers.map(p => p.x)) - Math.sqrt(3) / 2 * HEX_RADIUS;
    const maxX = Math.max(...centers.map(p => p.x)) + Math.sqrt(3) / 2 * HEX_RADIUS;
    const minZ = Math.min(...centers.map(p => p.z)) - HEX_RADIUS;
    const maxZ = Math.max(...centers.map(p => p.z)) + HEX_RADIUS;
    expect(floor).toHaveLength(4);
    expect(scene.meshes.some(mesh => mesh.name === 'vault-terminal-display')).toBe(true);
    expect(scene.meshes.some(mesh => mesh.name === 'vault-workbench-top')).toBe(true);
    for (const mesh of scene.meshes) {
      mesh.computeWorldMatrix(true);
      expect(mesh.isPickable, mesh.name).toBe(false);
      const bounds = mesh.getBoundingInfo().boundingBox;
      if (bounds.maximumWorld.y <= .3) continue;
      const clear = bounds.maximumWorld.x < minX || bounds.minimumWorld.x > maxX || bounds.maximumWorld.z < minZ || bounds.minimumWorld.z > maxZ;
      expect(clear, `${mesh.name} overlaps the playable board`).toBe(true);
    }
  });

  it('disposes the illustrated wall texture with its scene', () => {
    const { scene, wall } = room();
    const texture = wall.material.emissiveTexture;
    let disposed = false;
    texture.onDisposeObservable.add(() => { disposed = true; });
    scene.dispose();
    expect(disposed).toBe(true);
    expect(texture.getScene()).toBeNull();
  });
});
