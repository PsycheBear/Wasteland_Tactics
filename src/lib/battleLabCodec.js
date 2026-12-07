import { UNIT_DATABASE } from '../data/units.js';
import { ITEM_COMPONENTS, COMPLETED_ITEMS } from '../data/items.js';
import { LAB_COLUMNS, LAB_ROWS, LAB_MAX_UNITS } from '../data/battleLabPresets.js';

export const LAB_CODE_VERSION = 1;
export const LAB_CODE_MAX_LENGTH = 8192;
const knownItems = new Set([...Object.keys(ITEM_COMPONENTS), ...Object.keys(COMPLETED_ITEMS)]);
const fail = message => { throw new Error(message); };

function checkedSquad(squad, side) {
  if (!Array.isArray(squad) || squad.length > LAB_MAX_UNITS) {
    fail(`Each squad can contain up to ${LAB_MAX_UNITS} units.`);
  }
  const roster = new Set();
  const positions = new Set();
  return squad.map((unit, index) => {
    if (!unit || typeof unit !== 'object' || !Object.hasOwn(UNIT_DATABASE, unit.unitId)) {
      fail('The matchup contains an unknown unit.');
    }
    if (roster.has(unit.unitId)) fail('A squad can contain each unit only once.');
    roster.add(unit.unitId);
    if (!Number.isInteger(unit.row) || unit.row < 0 || unit.row >= LAB_ROWS
      || !Number.isInteger(unit.col) || unit.col < 0 || unit.col >= LAB_COLUMNS) {
      fail('A unit is positioned outside the board.');
    }
    const position = `${unit.row}:${unit.col}`;
    if (positions.has(position)) fail('Two units cannot occupy the same hex.');
    positions.add(position);
    if (!Number.isInteger(unit.stars) || unit.stars < 1 || unit.stars > 3
      || (UNIT_DATABASE[unit.unitId].notStarUpgradable && unit.stars !== 1)) {
      fail('The matchup contains an invalid star level.');
    }
    if (!Array.isArray(unit.items) || unit.items.length > 3
      || unit.items.some(itemId => typeof itemId !== 'string' || !knownItems.has(itemId))) {
      fail('A loadout contains an unknown item or more than three items.');
    }
    return {
      id: `${side}-${index}-${unit.unitId}`,
      unitId: unit.unitId,
      row: unit.row,
      col: unit.col,
      stars: unit.stars,
      items: [...unit.items],
    };
  });
}

function checkedConfig(config) {
  if (!config || typeof config !== 'object') fail('The matchup code is incomplete.');
  const seed = config.seed ?? 1337;
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) {
    fail('The simulation seed must be a whole number from 0 to 4294967295.');
  }
  return { blue: checkedSquad(config.blue, 'blue'), red: checkedSquad(config.red, 'red'), seed };
}

const packUnit = unit => [unit.unitId, unit.row, unit.col, unit.stars, unit.items];
const unpackUnit = unit => {
  if (!Array.isArray(unit) || unit.length !== 5) fail('The matchup code contains an incomplete unit.');
  return { unitId: unit[0], row: unit[1], col: unit[2], stars: unit[3], items: unit[4] };
};

/** Browser-safe, URL-safe code containing loadouts, positions and seed; no campaign save data. */
export function encodeLabConfig(config) {
  const { blue, red, seed } = checkedConfig(config);
  const json = JSON.stringify({ v: LAB_CODE_VERSION, b: blue.map(packUnit), r: red.map(packUnit), s: seed });
  return `lab=${btoa(json).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
}

/** Accept the code itself, a hash, or a full shared link. Throw a player-readable error. */
export function decodeLabConfig(input) {
  if (typeof input !== 'string' || !input.trim()) fail('Paste a Wasteland Battle Lab link or code.');
  if (input.length > LAB_CODE_MAX_LENGTH) fail('This matchup code is too large.');
  let code = input.trim();
  if (code.includes('#')) code = code.slice(code.indexOf('#') + 1);
  if (code.startsWith('lab=') || code.includes('&lab=')) {
    code = new URLSearchParams(code).get('lab') || '';
  }
  if (!/^[A-Za-z0-9_-]+$/.test(code)) fail('This is not a valid Wasteland Battle Lab code.');
  let payload;
  try {
    const base64 = code.replace(/-/g, '+').replace(/_/g, '/');
    payload = JSON.parse(atob(base64 + '='.repeat((4 - base64.length % 4) % 4)));
  } catch {
    fail('This matchup code could not be read. Check that the complete code was copied.');
  }
  if (!payload || typeof payload !== 'object' || payload.v !== LAB_CODE_VERSION) {
    fail('This matchup code uses an unsupported version.');
  }
  if (!Array.isArray(payload.b) || !Array.isArray(payload.r)
    || payload.b.length > LAB_MAX_UNITS || payload.r.length > LAB_MAX_UNITS) {
    fail(`Each squad can contain up to ${LAB_MAX_UNITS} units.`);
  }
  return checkedConfig({ blue: payload.b.map(unpackUnit), red: payload.r.map(unpackUnit), seed: payload.s });
}

/** Startup helper: unrelated or damaged URL hashes never prevent the campaign from opening. */
export function readLabHash(hash) {
  if (typeof hash !== 'string' || !/(?:^#?|&)lab=/.test(hash)) return null;
  try {
    return decodeLabConfig(hash);
  } catch {
    return null;
  }
}
