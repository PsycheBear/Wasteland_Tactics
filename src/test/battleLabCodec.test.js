import { describe, expect, it } from 'vitest';
import { BATTLE_LAB_PRESETS, cloneLabPreset, createLabUnit } from '../data/battleLabPresets.js';
import { decodeLabConfig, encodeLabConfig, LAB_CODE_MAX_LENGTH, readLabHash } from '../lib/battleLabCodec.js';

const canonical = squad => squad.map(({ unitId, row, col, stars, items }) => ({ unitId, row, col, stars, items }));
const rawCode = payload => `lab=${btoa(JSON.stringify(payload)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
const validPayload = () => ({ v: 1, b: [['cait', 0, 3, 2, ['power_armor']]], r: [['danse', 1, 2, 2, []]], s: 123 });

describe('Battle Lab presets and sharing', () => {
  it.each(BATTLE_LAB_PRESETS)('shares the full $name matchup without altering loadouts', preset => {
    const code = encodeLabConfig({ ...preset, seed: 4294967295 });
    const result = decodeLabConfig(`https://example.test/Wasteland_Tactics/#${code}`);
    expect(canonical(result.blue)).toEqual(canonical(preset.blue));
    expect(canonical(result.red)).toEqual(canonical(preset.red));
    expect(result.seed).toBe(4294967295);
    expect(new Set([...result.blue, ...result.red].map(unit => unit.id)).size).toBe(result.blue.length + result.red.length);
    expect(code.length).toBeLessThan(LAB_CODE_MAX_LENGTH);
    expect(code).toMatch(/^lab=[A-Za-z0-9_-]+$/);
  });

  it('loads fresh preset arrays and items every time', () => {
    const first = cloneLabPreset('steel-vs-science');
    first.blue[0].row = 3;
    first.blue[0].items.push('gauss_rifle');
    expect(cloneLabPreset('steel-vs-science').blue[0]).toMatchObject({ row: 0, items: ['power_armor'] });
  });

  it('enforces the Sole Survivor special star rule when making units', () => {
    expect(createLabUnit('sole-survivor', 0, 3, { stars: 3 }).stars).toBe(1);
  });

  it('can share empty boards for a fresh experiment', () => {
    expect(decodeLabConfig(encodeLabConfig({ blue: [], red: [], seed: 0 }))).toEqual({ blue: [], red: [], seed: 0 });
  });

  it.each([
    ['unknown roster unit', payload => { payload.b[0][0] = 'missing-champion'; }],
    ['prototype name as roster unit', payload => { payload.b[0][0] = '__proto__'; }],
    ['off-board row', payload => { payload.b[0][1] = 4; }],
    ['negative column', payload => { payload.b[0][2] = -1; }],
    ['fractional column', payload => { payload.b[0][2] = 1.5; }],
    ['out-of-range stars', payload => { payload.b[0][3] = 4; }],
    ['upgraded Sole Survivor', payload => { payload.b[0][0] = 'sole-survivor'; }],
    ['unknown item', payload => { payload.b[0][4] = ['missing-item']; }],
    ['too many items', payload => { payload.b[0][4] = Array(4).fill('power_armor'); }],
    ['duplicate unit', payload => { payload.b.push(['cait', 0, 2, 2, []]); }],
    ['duplicate hex', payload => { payload.b.push(['strong', 0, 3, 2, []]); }],
    ['too many units', payload => { payload.b = Array(9).fill(payload.b[0]); }],
    ['negative seed', payload => { payload.s = -1; }],
    ['string seed', payload => { payload.s = '123'; }],
    ['unsupported version', payload => { payload.v = 99; }],
  ])('rejects %s before it reaches the simulator', (_name, mutate) => {
    const payload = validPayload();
    mutate(payload);
    expect(() => decodeLabConfig(rawCode(payload))).toThrow(Error);
  });

  it.each(['', '#lab=broken', '#unrelated=page', null, '#lab=' + 'a'.repeat(LAB_CODE_MAX_LENGTH)])(
    'ignores unrelated or invalid startup hash %s', hash => {
      expect(readLabHash(hash)).toBeNull();
    },
  );

  it('reads a valid lab hash alongside other hash parameters', () => {
    const result = readLabHash(`#panel=test&${rawCode(validPayload())}`);
    expect(result.blue[0].unitId).toBe('cait');
    expect(result.seed).toBe(123);
  });
});
