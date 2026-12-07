import { UNIT_DATABASE } from '../data/units.js';
import { ITEM_COMPONENTS, COMPLETED_ITEMS } from '../data/items.js';

const knownItems = new Set([...Object.keys(ITEM_COMPONENTS), ...Object.keys(COMPLETED_ITEMS)]);

/** Copy a campaign/practice squad into the lab's eight-unique-unit format. */
export function prepareLabSquad(entries = []) {
  if (!Array.isArray(entries)) throw new Error('The squad could not be read.');
  const best = new Map();
  let skipped = 0;
  entries.forEach((entry, index) => {
    if (!entry) return;
    const unitId = entry.unitId || entry.id;
    if (!Object.hasOwn(UNIT_DATABASE, unitId)) { skipped++; return; }
    const def = UNIT_DATABASE[unitId];
    const stars = def.notStarUpgradable ? 1 : Math.max(1, Math.min(3, Math.floor(Number(entry.stars) || 1)));
    const position = Number.isInteger(entry.position) ? entry.position : index;
    const candidate = {
      id: `transfer-${unitId}`, unitId, stars,
      row: Number.isInteger(entry.row) ? entry.row : position < 7 ? 3 : 0,
      col: Number.isInteger(entry.col) ? entry.col : position % 7,
      items: (Array.isArray(entry.items) ? entry.items : []).filter(id => knownItems.has(id)).slice(0, 3),
    };
    if (best.has(unitId)) {
      skipped++;
      if (candidate.stars > best.get(unitId).stars) best.set(unitId, candidate);
    } else best.set(unitId, candidate);
  });
  const unique = [...best.values()];
  skipped += Math.max(0, unique.length - 8);
  const occupied = new Set();
  const squad = unique.slice(0, 8).map(unit => {
    const valid = unit.row >= 0 && unit.row < 4 && unit.col >= 0 && unit.col < 7;
    let position = valid ? unit.row * 7 + unit.col : -1;
    if (!valid || occupied.has(position)) {
      const rows = UNIT_DATABASE[unit.unitId].role === 'vanguard' || UNIT_DATABASE[unit.unitId].range === 'melee' ? [0, 1, 2, 3] : [3, 2, 1, 0];
      position = rows.flatMap(row => [3, 2, 4, 1, 5, 0, 6].map(col => row * 7 + col)).find(cell => !occupied.has(cell));
    }
    occupied.add(position);
    return { ...unit, row: Math.floor(position / 7), col: position % 7 };
  });
  if (!squad.length) throw new Error('Deploy at least one unit before sending a squad to the Battle Lab.');
  return { squad, skipped };
}
