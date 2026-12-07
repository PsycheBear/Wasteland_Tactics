import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { AUGMENT_POOL } from '../data/augments.js';
import { AUGMENT_ART_IDS, getAugmentArt } from '../data/augmentArt.js';

describe('local Vault perk artwork', () => {
  it('has a distinct bounded illustration for every offered perk, including companions', () => {
    expect([...AUGMENT_ART_IDS].sort()).toEqual(AUGMENT_POOL.map(augment => augment.id).sort());
    const cells = new Set();
    for (const augment of AUGMENT_POOL) {
      const art = getAugmentArt(augment), [x, y, width, height] = art.bounds;
      expect(width).toBe(512); expect(height).toBe(512);
      expect(x).toBeGreaterThanOrEqual(0); expect(y).toBeGreaterThanOrEqual(0);
      expect(x + width).toBeLessThanOrEqual(art.width); expect(y + height).toBeLessThanOrEqual(art.height);
      expect(art.category).toBeTruthy(); expect(art.alt.length).toBeGreaterThan(20);
      cells.add(`${art.url}:${art.bounds.join(',')}`);
    }
    expect(cells.size).toBe(AUGMENT_POOL.length);
    expect(getAugmentArt('__proto__')).toBeNull(); expect(getAugmentArt(null)).toBeNull();
  });

  it('ships optimized WebP atlases whose metadata matches the art catalog', () => {
    const artByUrl = new Map(AUGMENT_ART_IDS.map(id => { const art = getAugmentArt(id); return [art.url, art]; }));
    let runtimeBytes = 0;
    for (const art of artByUrl.values()) {
      const file = art.url.split('/').at(-1), folder = 'public/images/perks/';
      const runtime = readFileSync(`${folder}${file}`);
      expect(runtime.subarray(0, 4).toString()).toBe('RIFF'); expect(runtime.subarray(8, 12).toString()).toBe('WEBP');
      expect(art.width).toBeGreaterThan(0); expect(art.height).toBeGreaterThan(0);
      runtimeBytes += runtime.length;
    }
    expect(artByUrl.size).toBe(4); expect(runtimeBytes).toBeLessThan(1100000);
  });
});
