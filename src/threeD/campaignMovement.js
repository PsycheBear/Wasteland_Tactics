import { ARENA_COLUMNS, ARENA_ROWS, HEX_RADIUS, hexToWorld } from './hex3D.js';

const cells = Array.from({ length: ARENA_ROWS * ARENA_COLUMNS }, (_, i) => {
  const row = Math.floor(i / ARENA_COLUMNS), col = i % ARENA_COLUMNS;
  return { row, col, ...hexToWorld(row, col) };
});
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const pitch = Math.sqrt(3) * HEX_RADIUS;
const home = unit => cells[unit.row * ARENA_COLUMNS + unit.col];
const alive = unit => unit.alive !== false && unit.hp > 0;

// Campaign targets come from deployment slots. Keep this separate from the Lab,
// where the simulation itself owns movement, and never mutate campaign slots.
export function campaignDestinations(units, previous = new Map()) {
  const fighters = units.filter(unit => unit.zone !== 'bench');
  const living = fighters.filter(alive);
  const byId = new Map(living.map(unit => [unit.uid, unit]));
  const start = unit => previous.get(unit.uid) || home(unit);
  const positions = new Map(), occupied = new Set();
  function place(unit, cell) {
    positions.set(unit.uid, cell);
    if (alive(unit)) occupied.add(cell);
  }
  const pursuing = unit => unit.attackMode === 'melee' && byId.has(unit.opponentUid)
    && unit.action !== 'stunned' && unit.action !== 'casting';
  for (const unit of fighters) {
    if (!alive(unit) || !pursuing(unit)) place(unit, start(unit));
  }
  // If two melee opponents chase each other, meet halfway. Resolve these
  // pairs before their allies, so flankers approach the final point of contact.
  const nearestFree = score => {
    let best = null, cost = Infinity;
    for (const cell of cells) {
      if (occupied.has(cell)) continue;
      const value = score(cell);
      if (value < cost) { best = cell; cost = value; }
    }
    return best;
  };
  const approach = (unit, target) => {
    const from = start(unit);
    // Reserve a neighboring hex. Break ties by travel distance and give
    // screen-space separation to faces that would otherwise stack vertically.
    const cell = nearestFree(point => 16 * Math.max(0, distance(point, target) - pitch - .001)
      + distance(point, from) + (Math.abs(point.x - target.x) < .1 ? 1.2 : 0));
    place(unit, cell || from);
  };
  for (const unit of living) {
    if (positions.has(unit.uid)) continue;
    const target = byId.get(unit.opponentUid);
    if (target.opponentUid !== unit.uid || !pursuing(target)) continue;
    const a = start(unit), b = start(target);
    const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
    const anchor = nearestFree(cell => distance(cell, mid) + .25 * distance(cell, a));
    place(unit, anchor || a);
    approach(target, positions.get(unit.uid));
  }
  // A chain of attackers resolves from the stationary end. A cycle longer
  // than a duel takes its first unit as anchor to keep the traversal bounded.
  const resolve = unit => {
    if (positions.has(unit.uid)) return;
    const target = byId.get(unit.opponentUid);
    positions.set(unit.uid, start(unit));
    resolve(target);
    approach(unit, positions.get(target.uid));
  };
  living.forEach(resolve);
  return positions;
}
