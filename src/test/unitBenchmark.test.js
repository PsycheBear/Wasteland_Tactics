import { describe, expect, it } from 'vitest';
import { DEFAULT_BENCHMARK_CONFIG, benchmarkDelta, decodeBenchmarkConfig, encodeBenchmarkConfig, normalizeBenchmarkConfig, runUnitBenchmark, sampleBenchmarkAt } from '../systems/unitBenchmark.js';

const configuration = overrides => ({
  ...structuredClone(DEFAULT_BENCHMARK_CONFIG),
  duration: 10,
  trials: 2,
  candidateItemIds: ['gauss_rifle', 'vats_module'],
  ...overrides,
});

describe('equipment benchmark configuration', () => {
  it('round-trips experiments while discarding unsupported external fields', () => {
    const config = configuration();
    expect(decodeBenchmarkConfig(encodeBenchmarkConfig({ ...config, unsafe: 'ignored' }))).toEqual(config);
    expect(normalizeBenchmarkConfig({ ...config, unsafe: 'ignored' })).not.toHaveProperty('unsafe');
  });
  it('rejects invalid units, unknown gear, and oversized experiments', () => {
    expect(() => normalizeBenchmarkConfig(configuration({ unit: { unitId: '__proto__', stars: 2, items: [] } }))).toThrow(/roster/);
    expect(() => normalizeBenchmarkConfig(configuration({ alternateItems: ['fake-item'] }))).toThrow(/valid equipment/);
    expect(() => decodeBenchmarkConfig('x'.repeat(20001))).toThrow(/20,000/);
    expect(() => decodeBenchmarkConfig('{')).toThrow(/valid experiment JSON/);
  });
  it('validates bounded experiment inputs before running the engine', () => {
    expect(() => normalizeBenchmarkConfig(configuration({ duration: 0 }))).toThrow(/Duration/);
    expect(() => normalizeBenchmarkConfig(configuration({ trials: 31 }))).toThrow(/Trials/);
    expect(() => normalizeBenchmarkConfig(configuration({ target: { hp: 1800, def: 50, energyResist: 91, count: 1 } }))).toThrow(/Energy/);
    expect(() => normalizeBenchmarkConfig(configuration({ seed: -1 }))).toThrow(/Seed/);
    expect(() => normalizeBenchmarkConfig(configuration({ version: 100 }))).toThrow(/version/);
  });
});

describe('same-engine benchmark comparisons', () => {
  it('is deterministic and leaves the caller configuration unchanged', () => {
    const config = configuration();
    const copy = structuredClone(config);
    const first = runUnitBenchmark(config);
    expect(runUnitBenchmark(config)).toEqual(first);
    expect(config).toEqual(copy);
    expect(first.seeds).toHaveLength(config.trials);
    expect(new Set(first.seeds).size).toBe(config.trials);
  });
  it('always includes empty, A, and B and uses the same seeds for identical loadouts', () => {
    const result = runUnitBenchmark(configuration({ unit: { unitId: 'maxson', stars: 2, items: [] }, alternateItems: [], candidateItemIds: [] }));
    expect(result.series.map(entry => entry.key)).toEqual(['empty', 'current', 'alternate']);
    expect(result.series[0].metrics).toEqual(result.series[1].metrics);
    expect(result.series[1].timeline).toEqual(result.series[2].timeline);
    expect(result.series[1].vsEmpty).toEqual({ absolute: 0, percent: 0 });
  });
  it('adds a candidate to an empty slot and replaces only the chosen full-loadout slot', () => {
    const partial = runUnitBenchmark(configuration({ candidateItemIds: ['vats_module'], trials: 1, duration: 5 }));
    expect(partial.ranking[0].unit.items).toEqual(['gauss_rifle', 'vats_module']);
    const full = runUnitBenchmark(configuration({ unit: { unitId: 'maxson', stars: 3, items: ['gauss_rifle', 'power_armor', 'laser_sight'] }, replaceSlot: 1, candidateItemIds: ['vats_module'], trials: 1, duration: 5 }));
    expect(full.ranking[0].unit.items).toEqual(['gauss_rifle', 'vats_module', 'laser_sight']);
    expect(full.ranking[0].unit.stars).toBe(3);
    expect(full.ranking[0].replacedItemId).toBe('power_armor');
  });
  it('converts UI resistance percentages to the shared engine fraction', () => {
    const config = configuration({ unit: { unitId: 'maxson', stars: 2, items: ['vats_module'] }, alternateItems: [], candidateItemIds: [], duration: 20, trials: 1 });
    const plain = runUnitBenchmark(config).series[1];
    const resistant = runUnitBenchmark({ ...config, target: { ...config.target, energyResist: 50 } }).series[1];
    expect(plain.metrics.magic).toBeGreaterThan(0);
    expect(resistant.metrics.magic).toBeLessThan(plain.metrics.magic);
    expect(resistant.metrics.magic).toBeCloseTo(plain.metrics.magic * 0.5, 0);
  });
  it('ranks actual output and samples the average curves at valid fixed times', () => {
    const result = runUnitBenchmark(configuration({ duration: 13 }));
    expect(result.sampleTimes).toEqual([5, 10, 13]);
    expect(result.ranking[0].metrics.damage).toBeGreaterThanOrEqual(result.ranking[1].metrics.damage);
    const current = result.series.find(entry => entry.key === 'current');
    expect(sampleBenchmarkAt(current.timeline, 13).time).toBe(13);
    expect(sampleBenchmarkAt(current.timeline, 13).cumulativeDamage).toBeCloseTo(current.metrics.damage, 0);
    expect(sampleBenchmarkAt([], 5)).toBeNull();
  });
  it('reports bounded progress for all loadouts', () => {
    const progress = [];
    const result = runUnitBenchmark(configuration({ candidateItemIds: ['gauss_rifle'], trials: 1, duration: 5 }), { onProgress: update => progress.push(update) });
    expect(progress).toHaveLength(result.series.length);
    expect(progress.at(-1)).toEqual({ completed: result.series.length, total: result.series.length });
  });
  it('represents gains from a zero baseline without Infinity or NaN', () => {
    expect(benchmarkDelta(10, 0)).toEqual({ absolute: 10, percent: null });
    expect(benchmarkDelta(0, 0)).toEqual({ absolute: 0, percent: 0 });
    expect(benchmarkDelta(15, 10)).toEqual({ absolute: 5, percent: 50 });
  });
});
