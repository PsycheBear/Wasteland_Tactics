import { describe, expect, it } from 'vitest';
import { UNIT_KEYS, POOL_SIZES } from '../data/constants.js';
import { UNIT_DATABASE } from '../data/units.js';
import { PRACTICE_SCENARIOS } from '../data/practiceScenarios.js';
import { createPracticeState, practiceAction, copiesOf, getPracticeTraits, getPracticeReview, practiceSquad, validatePracticeState } from '../systems/practice.js';
import { encodePractice, decodePractice, readPracticeHash } from '../lib/practiceCodec.js';

const totalCopies = (state, id) => state.pool[id] + state.shop.filter(unitId => unitId === id).length
  + [...state.board, ...state.bench].filter(unit => unit?.unitId === id).reduce((sum, unit) => sum + copiesOf(unit), 0);
const inventoryTotals = state => Object.fromEntries(UNIT_KEYS.map(id => [id, totalCopies(state, id)]));
const action = (state, change) => { const result = practiceAction(state, change); expect(result.error).toBeUndefined(); expect(() => validatePracticeState(result.state)).not.toThrow(); return result.state; };

function arrangeShop(state, shop) {
  const next = decodePractice(encodePractice(state));
  for (const id of next.shop) if (id) next.pool[id]++;
  next.shop = Array(5).fill(null);
  for (const [index, id] of shop.entries()) if (id) { next.shop[index] = id; next.pool[id]--; }
  return validatePracticeState(next);
}

describe('Practice shops and finite pool', () => {
  it.each(PRACTICE_SCENARIOS)('creates a valid $name scenario with conserved unit copies', preset => {
    const state = createPracticeState(preset.options);
    for (const id of UNIT_KEYS) expect(totalCopies(state, id)).toBe(POOL_SIZES[UNIT_DATABASE[id].cost]);
    expect(state.shop.filter(Boolean).length).toBe(5);
  });

  it('reproduces the shop and future rerolls after a complete save/load', () => {
    let first = createPracticeState({ seed: 0, gold: 500, level: 8 });
    let second = decodePractice(encodePractice(first));
    for (let index = 0; index < 12; index++) {
      first = action(first, { type: 'reroll' }); second = action(second, { type: 'reroll' });
      expect(first.shop).toEqual(second.shop);
      expect(first.rngState).toBe(second.rngState);
    }
  });

  it('conserves every copy across repeated purchases, sales and rerolls', () => {
    let state = createPracticeState({ seed: 33, gold: 500, level: 8 });
    const supply = inventoryTotals(state);
    for (let index = 0; index < 20; index++) {
      state = action(state, { type: 'buy', index: 0 });
      const slot = state.bench.findIndex(Boolean);
      state = action(state, { type: 'sell', from: { zone: 'bench', index: slot } });
      state = action(state, { type: 'reroll' });
      expect(inventoryTotals(state)).toEqual(supply);
    }
  });

  it('returns unbought shop units before drawing from a nearly empty contested pool', () => {
    let state = createPracticeState({ seed: 12, gold: 100, level: 4 });
    state = arrangeShop(state, ['preston', 'preston', 'preston', 'preston', 'preston']);
    for (const id of UNIT_KEYS) state = action(state, { type: 'pool', unitId: id, value: 0 });
    const supply = inventoryTotals(state);
    state = action(state, { type: 'reroll' });
    expect(state.shop).toEqual(Array(5).fill('preston'));
    expect(inventoryTotals(state)).toEqual(supply);
    expect(state.pool.preston).toBe(0);
  });

  it('rejects an unaffordable purchase and preserves the offered copy', () => {
    const state = createPracticeState({ gold: 0 });
    const result = practiceAction(state, { type: 'buy', index: 0 });
    expect(result.state).toBe(state);
    expect(result.error).toContain('Not enough caps');
  });
});

describe('Practice upgrades, deployment and items', () => {
  it('chains three one-star copies into a two-star, then into a three-star on its original hex', () => {
    let state = createPracticeState({ gold: 50, board: [{ unitId: 'sturges', row: 0, col: 3, stars: 2, items: ['power_armor', 'gauss_rifle', 'vats_module'] }],
      bench: [{ unitId: 'sturges', stars: 2, items: ['rad_suit', 'combat_rifle'] }, { unitId: 'sturges', items: ['stimpak'] }, { unitId: 'sturges', items: ['fusion_cell'] }] });
    state = arrangeShop(state, ['sturges']);
    const supply = inventoryTotals(state);
    state = action(state, { type: 'buy', index: 0 });
    expect(state.board[3]).toMatchObject({ unitId: 'sturges', stars: 3, items: ['power_armor', 'gauss_rifle', 'vats_module'] });
    expect(state.bench.every(unit => unit === null)).toBe(true);
    expect(state.inventory).toEqual(['rad_suit', 'combat_rifle', 'stimpak', 'fusion_cell']);
    expect(state.stats.upgrades).toBe(2);
    expect(inventoryTotals(state)).toEqual(supply);
    const oldPool = state.pool.sturges;
    state = action(state, { type: 'sell', from: { zone: 'board', index: 3 } });
    expect(state.pool.sturges).toBe(oldPool + 9);
    expect(state.gold).toBe(58);
    expect(state.inventory.length).toBe(7);
  });

  it('buys an immediate upgrade on a full bench but rejects a non-combining purchase', () => {
    let state = createPracticeState({ gold: 100, bench: ['sturges', 'sturges', 'curie', 'preston', 'ronnie', 'dogmeat', 'glory', 'moira', 'magnolia'] });
    state = arrangeShop(state, ['sturges', 'cade']);
    state = action(state, { type: 'buy', index: 0 });
    expect(state.bench[0]).toMatchObject({ unitId: 'sturges', stars: 2 });
    expect(state.bench.length).toBe(9);
    expect(state.bench.filter(Boolean).length).toBe(8);
    state = action(state, { type: 'buy', index: 1 });
    state = arrangeShop(state, ['nick']);
    const result = practiceAction(state, { type: 'buy', index: 0 });
    expect(result.error).toContain('bench is full');
    expect(result.state).toBe(state);
    expect(state.shop[0]).toBe('nick');
  });

  it('enforces deployment capacity while allowing a bench-to-board swap', () => {
    let state = createPracticeState({ level: 4, board: ['sturges', 'preston', 'ronnie', 'curie'].map((unitId, col) => ({ unitId, row: 0, col })), bench: ['cait'] });
    expect(practiceAction(state, { type: 'move', from: { zone: 'bench', index: 0 }, to: { zone: 'board', index: 7 } }).error).toContain('allows 4');
    state = action(state, { type: 'move', from: { zone: 'bench', index: 0 }, to: { zone: 'board', index: 0 } });
    expect(state.board[0].unitId).toBe('cait'); expect(state.bench[0].unitId).toBe('sturges');
  });

  it('combines compatible equipped components and returns unequipped items to inventory', () => {
    let state = createPracticeState({ bench: ['cait'], inventory: ['fusion_cell', 'fusion_cell'] });
    state = action(state, { type: 'equip', to: { zone: 'bench', index: 0 }, itemIndex: 0 });
    state = action(state, { type: 'equip', to: { zone: 'bench', index: 0 }, itemIndex: 0 });
    expect(state.bench[0].items).toEqual(['gauss_rifle']);
    expect(state.inventory).toEqual([]);
    state = action(state, { type: 'unequip', from: { zone: 'bench', index: 0 }, itemIndex: 0 });
    expect(state.inventory).toEqual(['gauss_rifle']);
  });

  it('counts traits by unique deployed unit and transfers only the strongest duplicate to the lab', () => {
    const state = createPracticeState({ board: [{ unitId: 'preston', row: 2, col: 2 }, { unitId: 'preston', row: 2, col: 4, stars: 2 }, { unitId: 'ronnie', row: 3, col: 3 }] });
    expect(getPracticeTraits(state).find(trait => trait.id === 'minutemen')).toMatchObject({ count: 2, tier: 2 });
    expect(practiceSquad(state)).toHaveLength(2);
    expect(practiceSquad(state).find(unit => unit.unitId === 'preston')).toMatchObject({ stars: 2, row: 2, col: 4 });
  });
});

describe('Practice drills and share validation', () => {
  it('tracks skipped target offers, spending, upgrades, and timed roll speed', () => {
    let state = arrangeShop(createPracticeState({ gold: 100, goals: ['preston'], timerLimit: 60 }), ['preston', 'preston']);
    state = action(state, { type: 'buy', index: 0 });
    state = action(state, { type: 'reroll' });
    state = action(state, { type: 'timerStart' });
    for (let tick = 0; tick < 12; tick++) state = action(state, { type: 'tick', seconds: 5 });
    expect(state.timer).toMatchObject({ elapsed: 60, running: false });
    expect(getPracticeReview(state)).toMatchObject({ missed: 1, spent: 3, bought: 1, rolls: 1, rollsPerMinute: 1 });
  });

  it('preserves complete state in links while restoring clocks paused', () => {
    let state = createPracticeState(PRACTICE_SCENARIOS[1].options);
    state = action(state, { type: 'pool', unitId: 'deacon', value: 0 });
    state = action(state, { type: 'timerStart' });
    state = action(state, { type: 'tick', seconds: 3 });
    const decoded = decodePractice(`https://example.com/#${encodePractice(state)}`);
    expect(decoded).toEqual({ ...state, timer: { ...state.timer, running: false } });
    expect(readPracticeHash(`#${encodePractice(state)}`)).toEqual(decoded);
  });

  it('locks gameplay after a timer expires or a drill is finished, while allowing review and setup', () => {
    let state = createPracticeState({ timerLimit: 1, gold: 100 });
    state = action(state, { type: 'timerStart' });
    expect(practiceAction(state, { type: 'gold', value: 200 }).error).toContain('Pause');
    state = action(state, { type: 'tick', seconds: 2 });
    expect(state.timer).toMatchObject({ running: false, finished: true, elapsed: 1 });
    for (const type of ['buy', 'reroll', 'xp', 'move', 'sell', 'equip', 'timerStart']) {
      const result = practiceAction(state, { type, index: 0 });
      expect(result.state).toBe(state);
      expect(result.error).toContain('drill is complete');
    }
    state = action(state, { type: 'timerLimit', value: 60 });
    expect(state.timer.finished).toBe(false);
    state = action(state, { type: 'finish' });
    expect(practiceAction(state, { type: 'reroll' }).error).toContain('drill is complete');
  });

  it('keeps returned gear within the shared inventory capacity and avoids imported ID collisions', () => {
    let state = createPracticeState({ bench: [{ unitId: 'cait', items: ['power_armor'] }], inventory: Array(255).fill('fusion_cell') });
    state.nextId = 1;
    state = arrangeShop(state, ['preston']);
    state = action(state, { type: 'buy', index: 0 });
    expect(new Set(state.bench.filter(Boolean).map(unit => unit.id)).size).toBe(2);
    state = action(state, { type: 'sell', from: { zone: 'bench', index: 0 } });
    expect(state.inventory.length).toBe(256);
    expect(practiceAction(state, { type: 'addItem', itemId: 'stimpak' }).error).toContain('inventory is full');
    expect(() => encodePractice(state)).not.toThrow();
  });

  it.each([
    ['oversupplied pool', state => { state.pool.sturges = 13; state.bench[0] = { id: 'held', unitId: 'sturges', stars: 2, items: [] }; }],
    ['duplicate instance ids', state => { state.bench[0] = state.board.find(Boolean); }],
    ['unknown inventory', state => { state.inventory = ['not-an-item']; }],
    ['out-of-range stars', state => { state.board.find(Boolean).stars = 4; }],
    ['invalid version', state => { state.version = 99; }],
    ['invalid RNG', state => { state.rngState = -1; }],
    ['held copies exceeding the entire pool', state => { state.bench[0] = { id: 'impossible', unitId: 'maxson', stars: 3, items: [] }; state.pool.maxson = 0; state.shop = state.shop.map(id => id === 'maxson' ? null : id); }],
  ])('rejects %s before a shared scenario can be loaded', (_name, mutate) => {
    const state = createPracticeState(PRACTICE_SCENARIOS[0].options); mutate(state);
    const code = `practice=${btoa(JSON.stringify(state)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
    expect(() => decodePractice(code)).toThrow(Error);
  });
});
