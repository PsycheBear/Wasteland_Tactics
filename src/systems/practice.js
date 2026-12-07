import { UNIT_DATABASE } from '../data/units.js';
import { TRAITS } from '../data/traits.js';
import { ITEM_COMPONENTS, COMPLETED_ITEMS, findCompletedItem } from '../data/items.js';
import { UNIT_KEYS, POOL_SIZES, SHOP_ODDS, XP_TO_LEVEL } from '../data/constants.js';

export const PRACTICE_VERSION = 1;
export const PRACTICE_BOARD_SIZE = 28;
export const PRACTICE_BENCH_SIZE = 9;
export const PRACTICE_ITEMS = { ...ITEM_COMPONENTS, ...COMPLETED_ITEMS };
export const PRACTICE_STAT_KEYS = ['rolls', 'bought', 'sold', 'spent', 'xpSpent', 'missed', 'upgrades', 'actions'];
export const copiesOf = unit => unit ? 3 ** (unit.stars - 1) : 0;
export const xpToNextLevel = level => level >= 8 ? 0 : XP_TO_LEVEL[level + 1];
const own = (object, key) => typeof key === 'string' && Object.hasOwn(object, key);
const shoppable = id => UNIT_KEYS.includes(id);
const fail = message => { throw new Error(message); };
const integer = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
const clone = state => ({ ...state, board: state.board.map(u => u && ({ ...u, items: [...u.items] })), bench: state.bench.map(u => u && ({ ...u, items: [...u.items] })), inventory: [...state.inventory], shop: [...state.shop], pool: { ...state.pool }, timer: { ...state.timer }, goals: [...state.goals], stats: { ...state.stats } });
const allUnits = state => [...state.board, ...state.bench].filter(Boolean);
const heldCopies = (state, id) => allUnits(state).filter(u => u.unitId === id).reduce((sum, unit) => sum + copiesOf(unit), 0);
const shopCopies = (state, id) => state.shop.filter(value => value === id).length;
export const maxRemainingCopies = (state, id) => Math.max(0, POOL_SIZES[UNIT_DATABASE[id]?.cost] - heldCopies(state, id) - shopCopies(state, id));

/** Validate all state entering through storage or a shared link, including finite-pool conservation. */
export function validatePracticeState(input) {
  if (!input || input.version !== PRACTICE_VERSION) fail('This practice code uses an unsupported version.');
  if (!Array.isArray(input.board) || input.board.length !== 28 || !Array.isArray(input.bench) || input.bench.length !== 9) fail('This scenario has an invalid board or bench.');
  if (!integer(input.gold, 0, 9999) || !integer(input.level, 4, 8) || !integer(input.xp, 0, input.level === 8 ? 0 : xpToNextLevel(input.level) - 1)) fail('This scenario has invalid caps, level, or XP.');
  if (!integer(input.seed, 0, 0xffffffff) || !integer(input.rngState, 0, 0xffffffff) || !integer(input.nextId, 1, 1000000000)) fail('This scenario has invalid random state.');
  const ids = new Set();
  const unique = new Set();
  for (const unit of [...input.board, ...input.bench]) {
    if (unit === null) continue;
    if (!unit || !shoppable(unit.unitId) || typeof unit.id !== 'string' || !/^[A-Za-z0-9_-]{1,80}$/.test(unit.id) || ids.has(unit.id)) fail('This scenario contains an invalid or duplicate unit identifier.');
    ids.add(unit.id);
    if (!integer(unit.stars, 1, 3) || (UNIT_DATABASE[unit.unitId].notStarUpgradable && unit.stars !== 1)) fail('This scenario contains an invalid star level.');
    if (UNIT_DATABASE[unit.unitId].unique && unique.has(unit.unitId)) fail('This scenario contains more than one unique unit.');
    if (UNIT_DATABASE[unit.unitId].unique) unique.add(unit.unitId);
    if (!Array.isArray(unit.items) || unit.items.length > 3 || unit.items.some(id => !own(PRACTICE_ITEMS, id))) fail('This scenario contains an invalid unit loadout.');
  }
  if (input.board.filter(Boolean).length > input.level) fail('This scenario deploys more units than its level allows.');
  if (!Array.isArray(input.inventory) || input.inventory.length > 256 || input.inventory.some(id => !own(PRACTICE_ITEMS, id))
    || input.inventory.length + [...input.board, ...input.bench].filter(Boolean).reduce((sum, unit) => sum + unit.items.length, 0) > 256) fail('This scenario has invalid inventory.');
  if (!Array.isArray(input.shop) || input.shop.length !== 5 || input.shop.some(id => id !== null && !shoppable(id))) fail('This scenario has an invalid shop.');
  if (UNIT_KEYS.some(id => UNIT_DATABASE[id].unique && allUnits(input).filter(unit => unit.unitId === id).length + shopCopies(input, id) > 1)) fail('This scenario offers more than one copy of a unique unit.');
  if (!input.pool || typeof input.pool !== 'object' || UNIT_KEYS.some(id => !integer(input.pool[id], 0, POOL_SIZES[UNIT_DATABASE[id].cost]))) fail('This scenario has an invalid champion pool.');
  if (UNIT_KEYS.some(id => input.pool[id] + heldCopies(input, id) + shopCopies(input, id) > POOL_SIZES[UNIT_DATABASE[id].cost])) fail('This scenario contains more copies than the shared pool allows.');
  if (!input.timer || !integer(input.timer.limit, 0, 600) || !Number.isFinite(input.timer.elapsed) || input.timer.elapsed < 0 || input.timer.elapsed > 86400 || typeof input.timer.running !== 'boolean'
    || (input.timer.finished !== undefined && typeof input.timer.finished !== 'boolean')) fail('This scenario has an invalid timer.');
  if (!Array.isArray(input.goals) || input.goals.length > 8 || new Set(input.goals).size !== input.goals.length || input.goals.some(id => !shoppable(id))) fail('This scenario has invalid target units.');
  if (!input.stats || PRACTICE_STAT_KEYS.some(key => !Number.isFinite(input.stats[key]) || input.stats[key] < 0 || input.stats[key] > 1000000000)) fail('This scenario has invalid drill statistics.');
  return clone(input);
}

function random(state) {
  state.rngState = (state.rngState + 0x6D2B79F5) >>> 0;
  let t = state.rngState;
  t = Math.imul(t ^ t >>> 15, t | 1);
  t ^= t + Math.imul(t ^ t >>> 7, t | 61);
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
}

function drawShop(state) {
  // Unbought copies re-enter the pool before another shop is drawn.
  for (const id of state.shop) if (id) state.pool[id]++;
  state.shop = Array(5).fill(null);
  for (let slot = 0; slot < 5; slot++) {
    const eligible = id => state.pool[id] > 0 && !(UNIT_DATABASE[id].unique && allUnits(state).some(u => u.unitId === id))
      && (!UNIT_DATABASE[id].shopCapPerRefresh || shopCopies(state, id) < UNIT_DATABASE[id].shopCapPerRefresh);
    const costs = SHOP_ODDS[state.level].map((weight, index) => ({ cost: index + 1, weight }))
      .filter(entry => entry.weight > 0 && UNIT_KEYS.some(id => UNIT_DATABASE[id].cost === entry.cost && eligible(id)));
    if (!costs.length) break;
    let roll = random(state) * costs.reduce((sum, entry) => sum + entry.weight, 0);
    const cost = costs.find(entry => (roll -= entry.weight) < 0)?.cost || costs.at(-1).cost;
    const candidates = UNIT_KEYS.filter(id => UNIT_DATABASE[id].cost === cost && eligible(id));
    let pick = random(state) * candidates.reduce((sum, id) => sum + state.pool[id], 0);
    const id = candidates.find(key => (pick -= state.pool[key]) < 0) || candidates.at(-1);
    state.shop[slot] = id;
    state.pool[id]--;
  }
}

function freshId(state) {
  let id;
  do {
    id = `practice-${state.nextId}`;
    state.nextId = state.nextId >= 1000000000 ? 1 : state.nextId + 1;
  } while (allUnits(state).some(unit => unit.id === id));
  return id;
}

function makeUnit(state, spec) {
  const unitId = typeof spec === 'string' ? spec : spec.unitId;
  if (!shoppable(unitId)) fail('Choose a unit from the Wasteland roster.');
  const stars = UNIT_DATABASE[unitId].notStarUpgradable ? 1 : (spec.stars || 1);
  if (!integer(stars, 1, 3)) fail('This scenario has an invalid star level.');
  const unit = { id: freshId(state), unitId, stars, items: [...(spec.items || [])] };
  if (state.pool[unitId] < copiesOf(unit)) fail(`There are not enough copies of ${UNIT_DATABASE[unitId].name} in the shared pool.`);
  state.pool[unitId] -= copiesOf(unit);
  return unit;
}

export function createPracticeState(options = {}) {
  const seed = (options.seed ?? 1337) >>> 0;
  const state = {
    version: PRACTICE_VERSION, board: Array(28).fill(null), bench: Array(9).fill(null), inventory: [...(options.inventory || [])],
    gold: options.gold ?? 60, level: options.level ?? 6, xp: 0,
    pool: Object.fromEntries(UNIT_KEYS.map(id => [id, POOL_SIZES[UNIT_DATABASE[id].cost]])), shop: Array(5).fill(null),
    seed, rngState: seed, nextId: 1, timer: { limit: options.timerLimit ?? 60, elapsed: 0, running: false, finished: false }, goals: [...(options.goals || [])],
    stats: Object.fromEntries(PRACTICE_STAT_KEYS.map(key => [key, 0])),
  };
  for (const spec of options.board || []) {
    const index = spec.row * 7 + spec.col;
    if (!integer(index, 0, 27) || !integer(spec.row, 0, 3) || !integer(spec.col, 0, 6) || state.board[index]) fail('This scenario has an invalid deployment hex.');
    state.board[index] = makeUnit(state, spec);
  }
  for (const [index, spec] of (options.bench || []).entries()) {
    if (index >= 9) fail('The bench holds nine units.');
    if (spec) state.bench[index] = makeUnit(state, spec);
  }
  if (options.remaining) for (const [id, value] of Object.entries(options.remaining)) {
    if (shoppable(id)) state.pool[id] = Math.max(0, Math.min(maxRemainingCopies(state, id), value));
  }
  drawShop(state);
  return validatePracticeState(state);
}

function location(state, ref) {
  if (!ref || !['board', 'bench'].includes(ref.zone) || !integer(ref.index, 0, ref.zone === 'board' ? 27 : 8)) fail('Choose a board hex or bench slot.');
  return state[ref.zone];
}

function combine(state) {
  for (;;) {
    const groups = new Map();
    for (const zone of ['board', 'bench']) state[zone].forEach((unit, index) => {
      if (!unit || unit.stars >= 3 || UNIT_DATABASE[unit.unitId].notStarUpgradable) return;
      const key = `${unit.unitId}:${unit.stars}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({ zone, index, unit });
    });
    const group = [...groups.values()].find(entries => entries.length >= 3)?.slice(0, 3);
    if (!group) break;
    const base = group[0]; // Keep an existing deployed unit on its hex when possible.
    const items = group.flatMap(entry => entry.unit.items);
    for (const entry of group) state[entry.zone][entry.index] = null;
    state[base.zone][base.index] = { ...base.unit, stars: base.unit.stars + 1, items: items.slice(0, 3) };
    state.inventory.push(...items.slice(3));
    state.stats.upgrades++;
  }
}

/** Every action returns fresh state or the original state plus a player-readable error. */
export function practiceAction(current, action) {
  const state = clone(current);
  try {
    const finished = state.timer.finished || (state.timer.limit > 0 && state.timer.elapsed >= state.timer.limit);
    if (finished && ['buy', 'reroll', 'xp', 'sell', 'move', 'equip', 'unequip', 'timerStart'].includes(action.type)) fail('This drill is complete. Restart the scenario or save this board as a new starting scenario.');
    if (state.timer.running && ['gold', 'level', 'seed', 'pool', 'goal', 'timerLimit', 'addItem'].includes(action.type)) fail('Pause the drill before changing its starting settings.');
    switch (action.type) {
      case 'buy': {
        const unitId = state.shop[action.index];
        if (!unitId) fail('This shop slot is empty.');
        if (state.gold < UNIT_DATABASE[unitId].cost) fail('Not enough caps for this unit.');
        if (UNIT_DATABASE[unitId].unique && allUnits(state).some(unit => unit.unitId === unitId)) fail('Only one Sole Survivor can join your squad.');
        const empty = state.bench.findIndex(unit => !unit);
        // A temporary tenth slot allows a purchase that immediately combines on a full bench.
        state.bench[empty < 0 ? 9 : empty] = { id: freshId(state), unitId, stars: 1, items: [] };
        combine(state);
        if (state.bench[9]) fail('The bench is full. Sell or deploy a unit first.');
        state.bench.length = 9;
        state.shop[action.index] = null;
        state.gold -= UNIT_DATABASE[unitId].cost;
        state.stats.spent += UNIT_DATABASE[unitId].cost;
        state.stats.bought++;
        break;
      }
      case 'reroll':
        if (state.gold < 2) fail('Rerolling costs 2 caps.');
        state.stats.missed += state.shop.filter(id => id && state.goals.includes(id)).length;
        state.gold -= 2; state.stats.spent += 2; state.stats.rolls++;
        drawShop(state);
        break;
      case 'xp': {
        if (state.level >= 8) fail('Level 8 is the practice limit.');
        if (state.gold < 4) fail('Buying XP costs 4 caps.');
        state.gold -= 4; state.stats.spent += 4; state.stats.xpSpent += 4; state.xp += 4;
        while (state.level < 8 && state.xp >= xpToNextLevel(state.level)) { state.xp -= xpToNextLevel(state.level); state.level++; }
        if (state.level === 8) state.xp = 0;
        break;
      }
      case 'sell': {
        const zone = location(state, action.from);
        const unit = zone[action.from.index];
        if (!unit) fail('Select a unit to sell.');
        state.pool[unit.unitId] += copiesOf(unit);
        state.gold = Math.min(9999, state.gold + UNIT_DATABASE[unit.unitId].cost * copiesOf(unit));
        state.inventory.push(...unit.items);
        zone[action.from.index] = null;
        state.stats.sold++;
        break;
      }
      case 'move': {
        const from = location(state, action.from);
        const to = location(state, action.to);
        const unit = from[action.from.index];
        if (!unit) fail('Choose a unit to move.');
        const target = to[action.to.index];
        if (action.from.zone === 'bench' && action.to.zone === 'board' && !target && state.board.filter(Boolean).length >= state.level) fail(`Level ${state.level} allows ${state.level} deployed units.`);
        from[action.from.index] = target;
        to[action.to.index] = unit;
        break;
      }
      case 'equip': {
        const unit = location(state, action.to)[action.to.index];
        const itemId = state.inventory[action.itemIndex];
        if (!unit || !own(PRACTICE_ITEMS, itemId)) fail('Select a unit and an inventory item.');
        const component = own(ITEM_COMPONENTS, itemId);
        const pairIndex = component ? unit.items.findIndex(id => own(ITEM_COMPONENTS, id) && findCompletedItem(id, itemId)) : -1;
        if (pairIndex >= 0) unit.items[pairIndex] = findCompletedItem(unit.items[pairIndex], itemId)[0];
        else { if (unit.items.length >= 3) fail('A unit can equip three items. Remove gear first.'); unit.items.push(itemId); }
        state.inventory.splice(action.itemIndex, 1);
        break;
      }
      case 'unequip': {
        const unit = location(state, action.from)[action.from.index];
        if (!unit?.items[action.itemIndex]) fail('Choose an equipped item.');
        state.inventory.push(unit.items.splice(action.itemIndex, 1)[0]);
        break;
      }
      case 'addItem':
        if (!own(PRACTICE_ITEMS, action.itemId)) fail('Choose equipment from the roster.');
        if (state.inventory.length + allUnits(state).reduce((sum, unit) => sum + unit.items.length, 0) >= 256) fail('The practice inventory is full.');
        state.inventory.push(action.itemId);
        break;
      case 'gold': state.gold = Math.max(0, Math.min(9999, Math.floor(Number(action.value) || 0))); break;
      case 'level':
        if (!integer(action.value, 4, 8) || state.board.filter(Boolean).length > action.value) fail('Bench units before lowering your level.');
        state.level = action.value; state.xp = 0; break;
      case 'seed': state.seed = state.rngState = Math.max(0, Math.min(0xffffffff, Math.floor(Number(action.value) || 0))); break;
      case 'pool':
        if (!shoppable(action.unitId)) fail('Choose a unit in the pool.');
        state.pool[action.unitId] = Math.max(0, Math.min(maxRemainingCopies(state, action.unitId), Math.floor(Number(action.value) || 0))); break;
      case 'goal':
        if (!shoppable(action.unitId)) fail('Choose a target unit.');
        if (state.goals.includes(action.unitId)) state.goals = state.goals.filter(id => id !== action.unitId);
        else { if (state.goals.length >= 8) fail('Choose up to eight target units.'); state.goals.push(action.unitId); }
        break;
      case 'timerLimit': state.timer = { limit: Math.max(0, Math.min(600, Math.floor(Number(action.value) || 0))), elapsed: 0, running: false, finished: false }; break;
      case 'timerStart': state.timer.running = true; break;
      case 'timerPause': if (!state.timer.running) return { state: current }; state.timer.running = false; break;
      case 'finish': state.timer.running = false; state.timer.finished = true; break;
      case 'tick':
        if (!state.timer.running) return { state: current };
        state.timer.elapsed = Math.min(state.timer.limit || 86400, state.timer.elapsed + Math.max(0, Math.min(86400, Number(action.seconds) || 0)));
        if (state.timer.limit && state.timer.elapsed >= state.timer.limit) { state.timer.running = false; state.timer.finished = true; }
        return { state };
      default: fail('This practice action is unavailable.');
    }
    state.stats.actions++;
    return { state };
  } catch (error) { return { state: current, error: error.message }; }
}

export function getPracticeTraits(state) {
  const counts = {};
  const seen = new Set();
  for (const unit of state.board.filter(Boolean)) {
    if (seen.has(unit.unitId)) continue;
    seen.add(unit.unitId);
    for (const id of UNIT_DATABASE[unit.unitId].traits) counts[id] = (counts[id] || 0) + 1;
  }
  return Object.entries(counts).map(([id, count]) => {
    const tier = Object.keys(TRAITS[id].bonuses).map(Number).filter(n => count >= n).sort((a, b) => b - a)[0] || 0;
    return { id, count, tier, name: TRAITS[id].name, bonus: tier ? TRAITS[id].bonuses[tier] : '' };
  }).sort((a, b) => b.tier - a.tier || b.count - a.count);
}

export function getPracticeReview(state) {
  return { ...state.stats, elapsed: state.timer.elapsed, rollsPerMinute: state.timer.elapsed ? state.stats.rolls * 60 / state.timer.elapsed : 0,
    goalsDeployed: state.goals.filter(id => state.board.some(unit => unit?.unitId === id)).length, goalsTotal: state.goals.length,
    activeTraits: getPracticeTraits(state).filter(trait => trait.tier > 0).length };
}

/** Lab uses unique units. Repeated deployed copies are collapsed to the strongest copy. */
export function practiceSquad(state) {
  const best = new Map();
  state.board.forEach((unit, index) => {
    if (unit && (!best.has(unit.unitId) || best.get(unit.unitId).stars < unit.stars)) best.set(unit.unitId, { ...unit, items: [...unit.items], row: Math.floor(index / 7), col: index % 7 });
  });
  return [...best.values()];
}
