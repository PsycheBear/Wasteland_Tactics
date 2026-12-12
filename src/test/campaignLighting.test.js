import { afterEach, describe, expect, it } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { createArenaScene } from '../threeD/createArenaScene.js';

const resources = [];
afterEach(() => resources.splice(0).reverse().forEach(resource => resource.dispose()));

function room() {
  const engine = new NullEngine();
  resources.push(engine);
  const arena = createArenaScene(engine);
  resources.push(arena);
  arena.update({ boardMode: 'campaign', units: [] });
  arena.render(0);
  return arena;
}

describe('Campaign training room', () => {
  it('keeps both halves of the deck in color after the StandardMaterial lighting clamp', () => {
    const { scene } = room();
    for (const name of ['hex-0-0', 'hex-4-0']) {
      const material = scene.getMeshByName(name).material;
      const palette = Color3.FromHexString(material.metadata.paletteColor);
      // Emulate one concrete sample under the room's key and fill lights.
      // StandardMaterial clamps the lit tint BEFORE applying the grey atlas.
      const sample = .63137 * material.diffuseTexture.level;
      for (const channel of ['r', 'g', 'b']) {
        const displayed = Math.min(1, material.diffuseColor[channel] * 1.2) * sample;
        expect(displayed).toBeCloseTo(palette[channel] * 1.2);
      }
    }
  });

  it('bakes an opaque, symmetric falloff outside the board without changing the playable floor', () => {
    const { scene } = room();
    const floor = scene.getMeshByName('campaign-borderless-room-floor');
    const vertices = floor.getVerticesData('position'), colors = floor.getVerticesData('color');
    const at = (x, z) => {
      const index = vertices.findIndex((value, i) => i % 3 === 0 && value === x && vertices[i + 2] === z);
      expect(index).toBeGreaterThanOrEqual(0);
      return Array.from(colors.slice(index / 3 * 4, index / 3 * 4 + 4));
    };
    expect(at(0, 1)).toEqual([1, 1, 1, 1]);
    expect(at(-8, 1)).toEqual(at(8, 1));
    expect(at(10, 1)[0]).toBeLessThan(at(8, 1)[0]);
    expect(at(0, 9)[3]).toBe(1);
    const inlay = scene.meshes.find(mesh => mesh.metadata?.features?.includes('campaign-atomic-inlay'));
    expect(inlay.metadata.kind).toBe('campaign-deck');
    expect(inlay.isPickable).toBe(false);
  });

  it('animates only the two fan rotors and respects pause, reduced motion and lab mode', () => {
    const arena = room();
    const fans = arena.scene.meshes.filter(mesh => mesh.metadata?.feature === 'coolant-fan');
    expect(fans).toHaveLength(2);
    expect(fans.every(fan => !fan.isPickable && fan.isEnabled())).toBe(true);
    const angles = () => fans.map(fan => fan.rotation.y);
    const initial = angles();
    arena.render(.1);
    const moving = angles();
    expect(moving[0]).not.toBe(initial[0]);
    expect(moving[1]).toBeCloseTo(-moving[0]);
    arena.update({ paused: true });
    arena.render(.1);
    expect(angles()).toEqual(moving);
    arena.update({ paused: false, reducedAnimations: true });
    arena.render(.1);
    expect(angles()).toEqual(moving);
    arena.update({ boardMode: 'full' });
    expect(fans.every(fan => !fan.isEnabled())).toBe(true);
  });
});
