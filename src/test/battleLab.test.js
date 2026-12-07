import { describe, expect, it } from 'vitest';
import { simulateBattle, runBattleBatch, simulateUnitBenchmark, getLabTraits, labHexDistance } from '../systems/battleLab.js';
import { UNIT_DATABASE } from '../data/units.js';
import { BATTLE_LAB_PRESETS } from '../data/battleLabPresets.js';

const unit = (unitId, overrides = {}) => ({ id: unitId, unitId, row: 0, col: 3, stars: 1, items: [], ...overrides });
const frameUnit = (result, side, id) => result.frames[0].units.find(entry => entry.side === side && entry.id === id);

describe('battle lab seeded combat', () => {
  it('reproduces the complete replay and metrics for the same seed', () => {
    const blue = [unit('strong'), unit('curie', { row: 2, col: 2 })];
    const red = [unit('danse'), unit('maccready', { row: 3, col: 5 })];
    expect(simulateBattle(blue, red, { seed: 'reproducible' })).toEqual(simulateBattle(blue, red, { seed: 'reproducible' }));
  });

  it('does not mutate squads, items, roster definitions, or Math.random', () => {
    const blue = [unit('danse', { items: ['gauss_rifle'], stars: 2 })];
    const red = [unit('strong')];
    const before = JSON.stringify({ blue, red, roster: UNIT_DATABASE });
    const originalRandom = Math.random;
    simulateBattle(blue, red, { seed: 17 });
    expect(JSON.stringify({ blue, red, roster: UNIT_DATABASE })).toBe(before);
    expect(Math.random).toBe(originalRandom);
  });

  it('maps opposing front lines to adjacent hexes and keeps all movement on the arena', () => {
    const result = simulateBattle([unit('cait', { row: 3 })], [unit('dogmeat', { row: 3 })]);
    expect(frameUnit(result, 'blue', 'cait').row).toBe(7);
    expect(frameUnit(result, 'red', 'dogmeat').row).toBe(0);
    expect(labHexDistance({ row: 3, col: 3 }, { row: 4, col: 3 })).toBe(1);
    expect(result.frames.some(frame => frame.units[0].row < 7)).toBe(true);
    for (const frame of result.frames) {
      const living = frame.units.filter(entry => entry.alive);
      expect(new Set(living.map(entry => `${entry.row}:${entry.col}`)).size).toBe(living.length);
      for (const entry of living) {
        expect(entry.row).toBeGreaterThanOrEqual(0);
        expect(entry.row).toBeLessThan(8);
        expect(entry.col).toBeGreaterThanOrEqual(0);
        expect(entry.col).toBeLessThan(7);
      }
    }
  });

  it('enforces unique replay identities even when squads are copied', () => {
    const squad = [unit('cait')];
    const result = simulateBattle(squad, squad);
    expect(new Set(result.units.map(entry => entry.uid)).size).toBe(2);
    expect(result.units.map(entry => entry.instanceId)).toEqual(['cait', 'cait']);
  });

  it('uses actual star scaling and honors the Sole Survivor star restriction', () => {
    const one = simulateBattle([unit('danse')], []);
    const three = simulateBattle([unit('danse', { stars: 3 })], []);
    expect(three.units[0].maxHp / one.units[0].maxHp).toBeCloseTo(2.5);
    const unique = simulateBattle([unit('sole-survivor', { stars: 3 })], []);
    expect(unique.units[0].stars).toBe(1);
    expect(unique.units[0].maxHp).toBe(UNIT_DATABASE['sole-survivor'].hp);
  });

  it('applies real item health and starting mana while limiting equipment to three slots', () => {
    const result = simulateBattle([unit('curie', { items: ['rad_suit', 'vats_module', 'stimpak', 'stimpak'] })], []);
    const initial = result.frames[0].units[0];
    expect(initial.maxHp).toBe(900);
    expect(initial.ap).toBe(50);
    expect(result.units[0].items).toEqual(['rad_suit', 'vats_module', 'stimpak']);
  });

  it('counts distinct champions for traits and exposes all breakpoints', () => {
    const traits = getLabTraits([unit('danse'), unit('danse', { id: 'copy', col: 1 }), unit('cade')]);
    expect(traits.find(entry => entry.id === 'brotherhood')).toMatchObject({ count: 2, tier: 2, active: true, next: 4, thresholds: [2, 4, 6] });
    expect(traits.find(entry => entry.id === 'vanguard')).toMatchObject({ count: 1, tier: 0, active: false });
    expect(getLabTraits([unit('jack-cabot')]).find(entry => entry.id === 'cabot')).toMatchObject({ count: 1, tier: 1 });
  });

  it('applies faction and role bonuses together rather than overwriting one another', () => {
    const result = simulateBattle([unit('danse'), unit('cross', { col: 4 })], []);
    expect(frameUnit(result, 'blue', 'danse').maxHp).toBe(UNIT_DATABASE.danse.hp * 1.2);
    const casters = [unit('madison-li'), unit('mother-isolde', { col: 4 }), unit('moira', { col: 2 }), unit('magnolia', { col: 5 })];
    const instituteCasters = [unit('dima'), unit('virgil', { col: 4 }), unit('shaun', { col: 2 }), unit('jack-cabot', { col: 5 })];
    expect(getLabTraits(casters).find(entry => entry.id === 'caster').tier).toBe(4);
    expect(getLabTraits(instituteCasters).find(entry => entry.id === 'institute').tier).toBe(2);
  });

  it('tracks attacks, casts, damage types, and healing independently', () => {
    const result = simulateBattle(
      [unit('curie', { items: ['vats_module'], row: 1 }), unit('deathclaw', { col: 4, items: ['vats_module'] })],
      [unit('danse', { stars: 2, items: ['vats_module'] }), unit('strong', { col: 4 })],
      { seed: 6 },
    );
    expect(result.units.some(entry => entry.physical > 0)).toBe(true);
    expect(result.units.some(entry => entry.magic > 0)).toBe(true);
    expect(result.units.some(entry => entry.true > 0)).toBe(true);
    expect(result.units.find(entry => entry.id === 'curie').healing).toBeGreaterThan(0);
    expect(result.events.some(event => event.type === 'ability')).toBe(true);
    for (const entry of result.units) {
      expect(entry.damage).toBeCloseTo(entry.physical + entry.magic + entry.true, 0);
      expect(entry.tanking).toBeGreaterThanOrEqual(0);
      expect(entry.hp).toBeGreaterThanOrEqual(0);
      expect(entry.hp).toBeLessThanOrEqual(entry.maxHp);
    }
  });

  it('provides a terminal replay frame matching the result', () => {
    const result = simulateBattle([unit('deathclaw', { stars: 3 })], [unit('cade')]);
    expect(result.winner).toBe('blue');
    expect(result.frames.at(-1).time).toBe(result.duration);
    expect(result.frames.at(-1).units.filter(entry => entry.side === 'red' && entry.alive)).toHaveLength(0);
    expect(result.survivors).toEqual({ blue: 1, red: 0 });
  });

  it('does not capture replay data for batch-only trials', () => {
    const result = simulateBattle([unit('cait')], [unit('dogmeat')], { captureReplay: false });
    expect(result.frames).toEqual([]);
    expect(result.events).toEqual([]);
    expect(result.units.some(entry => entry.damage > 0)).toBe(true);
  });

  it('does not turn each small poison tick into a fresh on-hit mana gain', () => {
    const result = simulateBattle(
      [unit('moira', { row: 3, items: ['vats_module', 'vats_module'] })],
      [unit('strong', { row: 3 })], { maxTime: 0.8 },
    );
    const target = result.frames.at(-1).units.find(entry => entry.id === 'strong');
    expect(target.hp).toBeLessThan(target.maxHp);
    expect(target.ap).toBe(0);
    expect(result.events.filter(entry => entry.type === 'ability')).toHaveLength(1);
  });

  it('handles empty sides and terminates stalemates with a draw', () => {
    expect(simulateBattle([], []).winner).toBe('draw');
    expect(simulateBattle([], [unit('curie')]).winner).toBe('red');
    const short = simulateBattle([unit('curie', { row: 3 })], [unit('curie', { row: 3 })], { maxTime: 0.5 });
    expect(short.winner).toBe('draw');
    expect(short.timedOut).toBe(true);
    expect(short.duration).toBe(0.5);
  });

  it('omits malformed entries with warnings instead of corrupting the board', () => {
    const result = simulateBattle([unit('unknown'), unit('cait'), unit('dogmeat'), unit('strong', { row: 7 })], []);
    expect(result.units).toHaveLength(1);
    expect(result.warnings).toHaveLength(3);
    expect(result.units[0].id).toBe('cait');
  });

  it('spawns temporary synths without overlapping living units or double-counting their damage', () => {
    const result = simulateBattle([unit('shaun', { items: ['vats_module'], row: 3 })], [unit('danse', { stars: 3 })], { seed: 12 });
    expect(result.frames.some(frame => frame.units.some(entry => entry.summoned))).toBe(true);
    expect(result.units).toHaveLength(2);
    for (const frame of result.frames) {
      const cells = frame.units.filter(entry => entry.alive).map(entry => `${entry.row}:${entry.col}`);
      expect(new Set(cells).size).toBe(cells.length);
    }
  });
});

describe('unit benchmark uses the shared battle engine', () => {
  it('is reproducible and runs full duration against replenishing inert targets', () => {
    const subject = unit('danse', { stars: 3, items: ['gauss_rifle'] });
    const options = { seed: 17, duration: 10, target: { hp: 1, def: 50, energyResist: 0.25, count: 3 } };
    const before = JSON.stringify(subject);
    const result = simulateUnitBenchmark(subject, options);
    expect(result).toEqual(simulateUnitBenchmark(subject, options));
    expect(JSON.stringify(subject)).toBe(before);
    expect(result.duration).toBe(10);
    expect(result.metrics.damage).toBeGreaterThan(100);
    expect(result.metrics.tanking).toBe(0);
    expect(result.metrics.kills).toBe(0);
    expect(result.timeline.at(-1).time).toBe(10);
    expect(result.timeline.at(-1).cumulativeDamage).toBeCloseTo(result.metrics.damage, 0);
    expect(result.timeline.every(entry => entry.row === 4 && entry.col === 3 && Number.isFinite(entry.ap))).toBe(true);
  });

  it('isolates physical defense and energy resistance instead of mixing damage types', () => {
    const source = unit('danse', { items: ['vats_module'] });
    const clear = simulateUnitBenchmark(source, { seed: 12, duration: 15, target: { def: 0 } });
    const armor = simulateUnitBenchmark(source, { seed: 12, duration: 15, target: { def: 100 } });
    const energy = simulateUnitBenchmark(source, { seed: 12, duration: 15, target: { def: 0, energyResist: 0.5 } });
    expect(armor.metrics.physical).toBeCloseTo(clear.metrics.physical * 0.5, 0);
    expect(armor.metrics.magic).toBe(clear.metrics.magic);
    expect(energy.metrics.magic).toBeCloseTo(clear.metrics.magic * 0.5, 0);
    expect(energy.metrics.physical).toBe(clear.metrics.physical);
  });

  it('makes configured target count matter to area abilities', () => {
    const source = unit('danse', { items: ['vats_module', 'vats_module'] });
    const single = simulateUnitBenchmark(source, { duration: 2, target: { count: 1 } });
    const area = simulateUnitBenchmark(source, { duration: 2, target: { count: 3 } });
    expect(area.metrics.magic).toBe(single.metrics.magic * 3);
    expect(single.metrics.casts).toBe(1);
  });

  it('delays cast effects, locks mana, then performs recovery and a fresh attack windup', () => {
    const result = simulateUnitBenchmark(unit('danse', { items: ['vats_module', 'vats_module'] }), { duration: 2 });
    const start = result.events.find(event => event.type === 'cast-start').time;
    expect(result.metrics.firstCast - start).toBeCloseTo(0.4);
    expect(result.metrics.firstAttack).toBeGreaterThanOrEqual(result.metrics.firstCast + 0.15 + 0.3 - 1e-9);
    expect(result.timeline.some(entry => entry.action === 'casting' && entry.manaLocked && entry.ap === 0)).toBe(true);
    expect(result.timeline.some(entry => entry.action === 'windup' && entry.windupRemaining > 0)).toBe(true);
    expect(result.events.filter(event => event.type === 'attack')).toHaveLength(result.metrics.attacks);
  });

  it('uses own tuning consistently for melee and ranged windups and rejects unknown subjects', () => {
    const melee = simulateUnitBenchmark(unit('strong'), { duration: 1 });
    const ranged = simulateUnitBenchmark(unit('nick'), { duration: 1 });
    expect(melee.metrics.firstAttack).toBe(0.25);
    expect(ranged.metrics.firstAttack).toBe(0.35);
    expect(() => simulateUnitBenchmark(unit('unknown'))).toThrow('Choose a Wasteland unit');
  });
});

describe('battle lab repeated trials', () => {
  it('sums decisive outcomes and captures a reproducible representative battle', () => {
    const blue = [unit('deathclaw', { stars: 3 })];
    const red = [unit('cade')];
    const result = runBattleBatch(blue, red, { seed: 22, iterations: 12 });
    expect(result.wins).toEqual({ blue: 12, red: 0, draw: 0 });
    expect(result.winRate).toEqual({ blue: 1, red: 0, draw: 0 });
    expect(result.representative).toEqual(simulateBattle(blue, red, { seed: result.representative.seed }));
    expect(result.units).toHaveLength(2);
  });

  it('reports real draws independently from either side’s win probability', () => {
    const result = runBattleBatch([unit('curie', { row: 3 })], [unit('curie', { row: 3 })], { iterations: 4, maxTime: 0.5 });
    expect(result.wins).toEqual({ blue: 0, red: 0, draw: 4 });
    expect(result.winRate).toEqual({ blue: 0, red: 0, draw: 1 });
    expect(result.representative.winner).toBe('draw');
  });

  it('runs the complete default matchup for 100 seeded fights', () => {
    const preset = BATTLE_LAB_PRESETS[0];
    const result = runBattleBatch(preset.blue, preset.red, { seed: 2026, iterations: 100 });
    expect(Object.values(result.wins).reduce((a, b) => a + b, 0)).toBe(100);
    expect(result.units).toHaveLength(preset.blue.length + preset.red.length);
    expect(result.representative.frames.length).toBeGreaterThan(1);
    expect(result.units.every(entry => Number.isFinite(entry.damage) && Number.isFinite(entry.healing))).toBe(true);
    expect(result.warnings).toEqual([]);
  }, 15000);
});
