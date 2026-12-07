import { UNIT_DATABASE } from '../data/units.js';
import { ITEM_COMPONENTS, COMPLETED_ITEMS } from '../data/items.js';
import { simulateUnitBenchmark } from './battleLab.js';

const ITEMS = { ...ITEM_COMPONENTS, ...COMPLETED_ITEMS };
export const DEFAULT_BENCHMARK_CONFIG = {
  version: 1,
  unit: { unitId: 'maxson', stars: 2, items: ['gauss_rifle'] },
  alternateItems: ['combat_rifle', 'laser_sight'],
  target: { hp: 1800, def: 60, energyResist: 0, count: 1 },
  duration: 30,
  seed: 1337,
  trials: 10,
  replaceSlot: 0,
  candidateItemIds: Object.keys(COMPLETED_ITEMS),
};

function bounded(value, min, max, label, integer = false) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max || (integer && !Number.isInteger(value))) {
    throw new Error(`${label} must be ${integer ? 'a whole number' : 'a number'} from ${min} to ${max}.`);
  }
  return value;
}
function itemList(items, max = 3) {
  if (!Array.isArray(items) || items.length > max || items.some(id => typeof id !== 'string' || !Object.hasOwn(ITEMS, id))) {
    throw new Error(`Choose up to ${max} valid equipment items.`);
  }
  return [...items];
}

/** Validate external JSON and return only supported experiment fields. */
export function normalizeBenchmarkConfig(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Paste a valid benchmark experiment.');
  if (input.version !== undefined && input.version !== 1) throw new Error('This benchmark version is not supported.');
  const unitId = input.unit?.unitId;
  if (typeof unitId !== 'string' || !Object.hasOwn(UNIT_DATABASE, unitId)) throw new Error('Choose a unit from the Wasteland roster.');
  const stars = bounded(input.unit.stars, 1, 3, 'Stars', true);
  const target = input.target;
  if (!target || typeof target !== 'object') throw new Error('Target settings are missing.');
  const candidateItemIds = itemList(input.candidateItemIds ?? Object.keys(COMPLETED_ITEMS), 40);
  return {
    version: 1,
    unit: { unitId, stars: UNIT_DATABASE[unitId].notStarUpgradable ? 1 : stars, items: itemList(input.unit.items) },
    alternateItems: itemList(input.alternateItems ?? []),
    target: {
      hp: bounded(target.hp, 100, 100000, 'Target HP'),
      def: bounded(target.def, 0, 1000, 'Target defense'),
      energyResist: bounded(target.energyResist, 0, 90, 'Energy resistance'),
      count: bounded(target.count, 1, 6, 'Target count', true),
    },
    duration: bounded(input.duration, 5, 60, 'Duration', true),
    seed: bounded(input.seed, 0, 4294967295, 'Seed', true),
    trials: bounded(input.trials, 1, 30, 'Trials', true),
    replaceSlot: bounded(input.replaceSlot ?? 0, 0, 2, 'Replacement slot', true),
    candidateItemIds: [...new Set(candidateItemIds)],
  };
}

export function decodeBenchmarkConfig(value) {
  if (typeof value !== 'string' || value.length > 20000) throw new Error('Experiment JSON must be under 20,000 characters.');
  let parsed;
  try { parsed = JSON.parse(value); } catch { throw new Error('This is not valid experiment JSON.'); }
  return normalizeBenchmarkConfig(parsed);
}
export const encodeBenchmarkConfig = config => JSON.stringify(normalizeBenchmarkConfig(config), null, 2);
export function benchmarkDelta(value, reference) {
  const absolute = value - reference;
  return { absolute, percent: reference === 0 ? (absolute === 0 ? 0 : null) : absolute / reference * 100 };
}

function averageRuns(runs) {
  const keys = new Set(runs.flatMap(run => Object.keys(run.metrics)));
  const metrics = {};
  for (const key of keys) {
    const numbers = runs.map(run => run.metrics[key]).filter(value => typeof value === 'number' && Number.isFinite(value));
    metrics[key] = numbers.length ? numbers.reduce((sum, value) => sum + value, 0) / numbers.length : null;
  }
  const timeline = runs[0].timeline.map((point, index) => {
    const result = { ...point };
    for (const key of ['damage', 'cumulativeDamage', 'dps', 'hp', 'ap', 'apMax', 'attackSpeed', 'attackProgress', 'castRemaining']) {
      const values = runs.map(run => run.timeline[index]?.[key]).filter(value => typeof value === 'number' && Number.isFinite(value));
      if (values.length) result[key] = values.reduce((sum, value) => sum + value, 0) / values.length;
    }
    return result;
  });
  return { metrics, timeline, events: runs[0].events, warnings: [...new Set(runs.flatMap(run => run.warnings || []))] };
}

/** Run each loadout through the same engine and trial seeds. Safe in a Worker. */
export function runUnitBenchmark(rawConfig, { onProgress } = {}) {
  const config = normalizeBenchmarkConfig(rawConfig);
  const baseUnit = { ...config.unit, id: 'benchmark-unit', row: 0, col: 3 };
  const candidates = config.candidateItemIds.map(itemId => {
    const items = [...config.unit.items];
    const replacedItemId = items.length === 3 ? items[config.replaceSlot] : null;
    if (items.length < 3) items.push(itemId); else items[config.replaceSlot] = itemId;
    return { key: `item-${itemId}`, label: ITEMS[itemId].name, itemId, replacedItemId, items };
  });
  const definitions = [
    { key: 'empty', label: 'No equipment', items: [] },
    { key: 'current', label: 'Loadout A', items: config.unit.items },
    { key: 'alternate', label: 'Loadout B', items: config.alternateItems },
    ...candidates,
  ];
  const seeds = Array.from({ length: config.trials }, (_, index) => (config.seed + Math.imul(index, 2654435761)) >>> 0);
  const series = definitions.map((definition, index) => {
    const unit = { ...baseUnit, items: [...definition.items] };
    const runs = seeds.map(seed => simulateUnitBenchmark(unit, { seed, duration: config.duration, target: { ...config.target, energyResist: config.target.energyResist / 100 } }));
    onProgress?.({ completed: index + 1, total: definitions.length });
    return { ...definition, unit, trials: config.trials, ...averageRuns(runs) };
  });
  const current = series.find(entry => entry.key === 'current');
  const empty = series.find(entry => entry.key === 'empty');
  for (const entry of series) {
    entry.vsCurrent = benchmarkDelta(entry.metrics.damage || 0, current.metrics.damage || 0);
    entry.vsEmpty = benchmarkDelta(entry.metrics.damage || 0, empty.metrics.damage || 0);
  }
  const ranking = series.filter(entry => entry.itemId).sort((a, b) => b.metrics.damage - a.metrics.damage || a.label.localeCompare(b.label));
  const sampleTimes = [...new Set([5, 10, 15, 20, 25, config.duration].filter(time => time <= config.duration))].sort((a, b) => a - b);
  return { config, seeds, series, ranking, sampleTimes, warnings: [...new Set(series.flatMap(entry => entry.warnings))] };
}

export function sampleBenchmarkAt(timeline, time) {
  return [...timeline].reverse().find(point => point.time <= time) || timeline[0] || null;
}
