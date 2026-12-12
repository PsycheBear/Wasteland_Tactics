import { afterEach, describe, expect, it, vi } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { Scene } from '@babylonjs/core/scene.js';
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { drawCombatReadouts } from '../threeD/combatReadouts.js';

let engine;
afterEach(() => { engine?.dispose(); vi.unstubAllGlobals(); });
function setup() {
  engine = new NullEngine();
  const scene = new Scene(engine);
  const camera = new ArcRotateCamera('camera', Math.PI / 2, 1, 14, Vector3.Zero(), scene);
  camera.getViewMatrix(true); camera.getProjectionMatrix(true);
  const actor = { position: Vector3.Zero(), standingHeight: 2.4 };
  const actors = new Map([['B', actor]]);
  const calls = [];
  const ctx = { setTransform: vi.fn(), save() {}, restore() {}, clearRect: vi.fn(), strokeText: vi.fn(),
    measureText: label => ({ width: label.length * 10 }),
    fillText(label, x, y) { calls.push({ label, x, y, alpha: this.globalAlpha, color: this.fillStyle, font: this.font }); } };
  const canvas = { clientWidth: 800, clientHeight: 500, getContext: () => ctx };
  const draw = (events, time, reduced) => {
    drawCombatReadouts(canvas, camera, actors, events, time, reduced);
    return calls.splice(0);
  };
  return { draw, ctx, actor, canvas };
}
const hit = { time: 1, sourceUid: 'A', targetUid: 'B', type: 'physical', amount: 40, cause: 'attack' };

describe('floating battle feedback', () => {
  it('draws one stroked label for paired attack and damage, with separate healing and critical hits', () => {
    const { draw, ctx } = setup();
    const events = [{ ...hit, type: 'attack' }, hit, { ...hit, sourceUid: 'C', type: 'magic', amount: 53, isCrit: true },
      { ...hit, type: 'heal', amount: 12.2 }];
    const labels = draw(events, 1.15);
    expect(labels.map(l => l.label)).toEqual(['40', '53!', '+12']);
    expect(new Set(labels.map(l => l.color)).size).toBe(3);
    expect(new Set(labels.map(l => l.y)).size).toBe(3);
    expect(ctx.strokeText).toHaveBeenCalledTimes(3);
  });

  it('keeps misses apart from dodge heals, ignores unrelated and invalid events', () => {
    const { draw } = setup();
    const labels = draw([hit, { ...hit, type: 'dodge', amount: 0 }, { ...hit, type: 'heal' }, { ...hit, type: 'ability' },
      { ...hit, amount: -1 }, { ...hit, targetUid: 'unknown' }, { ...hit, time: 1.5 }, { ...hit, time: 0 }], 1.1);
    expect(labels.map(l => l.label)).toEqual(['MISS', '+40']);
  });

  it('tracks the moving head, replays exactly, and supports a motion-free view', () => {
    const { draw, actor } = setup();
    const sample = draw([hit], 1.05);
    expect(draw([hit], 1.05)).toEqual(sample);
    expect(draw([hit], 1.76)[0].alpha).toBeLessThan(1);
    expect(draw([hit], 1.05)).toEqual(sample);
    expect(draw([hit], 1.02, true)).toEqual(draw([hit], 1.5, true));
    actor.position.x += 1;
    expect(draw([hit], 1.05)[0].x).not.toBeCloseTo(sample[0].x);
  });

  it('limits raster scale, clears expired labels once, and skips a missing layer', () => {
    vi.stubGlobal('devicePixelRatio', 3);
    const { draw, ctx, canvas } = setup();
    draw([hit], 1);
    expect(canvas.width).toBe(1200); expect(canvas.height).toBe(750);
    draw([], 2); draw([], 3);
    expect(ctx.clearRect).toHaveBeenCalledTimes(2);
    expect(() => drawCombatReadouts(null)).not.toThrow();
  });
});
