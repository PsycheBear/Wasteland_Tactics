import { UNIT_DATABASE } from './units.js';

export const LAB_ROWS = 4;
export const LAB_COLUMNS = 7;
export const LAB_MAX_UNITS = 8;

let nextLabId = 0;

/** Local row zero always faces the opposing squad; row three is the backline. */
export function createLabUnit(unitId, row, col, { id, stars = 2, items = [] } = {}) {
  if (!Object.hasOwn(UNIT_DATABASE, unitId)) throw new Error('Choose a unit from the Wasteland roster.');
  const unit = UNIT_DATABASE[unitId];
  return {
    id: id || `lab-${unitId}-${++nextLabId}`,
    unitId,
    row,
    col,
    stars: unit.notStarUpgradable ? 1 : stars,
    items: [...items],
  };
}

function squad(side, entries) {
  return entries.map(([unitId, row, col, items = [], stars = 2], index) =>
    createLabUnit(unitId, row, col, { id: `${side}-${index}-${unitId}`, stars, items }));
}

// These are starting points for experimentation, rather than ranked recommendations.
export const BATTLE_LAB_PRESETS = [
  {
    id: 'steel-vs-science',
    name: 'Steel vs. Science',
    description: 'Brotherhood armor meets Institute ability power. Move the Courser around the frontline.',
    blueName: 'Brotherhood of Steel',
    redName: 'The Institute',
    blue: squad('blue', [
      ['danse', 0, 2, ['power_armor'], 3],
      ['sarah-lyon', 0, 4, ['rad_hardened_plating']],
      ['cross', 1, 3, [], 3],
      ['ingram', 2, 2, ['combat_medic']],
      ['cade', 2, 4],
      ['maxson', 3, 1, ['gauss_rifle', 'combat_rifle'], 3],
      ['madison-li', 3, 5, ['vats_module']],
    ]),
    red: squad('red', [
      ['strong', 0, 2, ['power_armor']],
      ['zeek', 0, 4, ['rad_hardened_plating']],
      ['virgil', 2, 1],
      ['shaun', 2, 5, ['vats_module']],
      ['dima', 3, 2, ['combat_medic']],
      ['x6-88', 3, 4, ['gauss_rifle', 'quantum_scope']],
      ['jack-cabot', 3, 6, ['nuka_nuke']],
    ]),
  },
  {
    id: 'shadow-vs-armor',
    name: 'Shadow vs. Armor',
    description: 'Railroad dodge and long-range fire against a wall of power armor.',
    blueName: 'Railroad Cell',
    redName: 'Steel Vanguard',
    blue: squad('blue', [
      ['glory', 0, 2, ['power_armor']],
      ['tom', 0, 4, ['chameleon_armor']],
      ['cait', 1, 3, ['rad_suit'], 3],
      ['desdemona', 2, 3, ['vats_module'], 3],
      ['deacon', 3, 0, ['gauss_rifle', 'laser_sight'], 3],
      ['maccready', 3, 6, ['combat_rifle'], 3],
    ]),
    red: squad('red', [
      ['danse', 0, 2, ['power_armor'], 1],
      ['sarah-lyon', 0, 4, ['ballistic_weave'], 1],
      ['cross', 1, 3, ['super_stimpak'], 1],
      ['cade', 2, 2],
      ['ingram', 2, 4, ['combat_medic']],
      ['maxson', 3, 3, ['gauss_rifle'], 1],
    ]),
  },
  {
    id: 'settlement-defense',
    name: 'Settlement Defense',
    description: 'Minutemen adjacency buffs and Vault healing face an aggressive Wastelander squad.',
    blueName: 'Sanctuary Guard',
    redName: 'Wasteland Hunters',
    blue: squad('blue', [
      ['sole-survivor', 0, 3, ['power_armor', 'combat_rifle']],
      ['sturges', 1, 2, ['combat_medic'], 3],
      ['nick', 1, 4, [], 3],
      ['preston', 2, 2, ['gauss_rifle'], 3],
      ['ronnie', 2, 3, ['combat_rifle'], 3],
      ['piper', 2, 4, [], 3],
      ['curie', 3, 3, ['vats_module'], 3],
    ]),
    red: squad('red', [
      ['deathclaw', 0, 2, ['plasma_cleaver']],
      ['strong', 0, 4, ['power_armor'], 1],
      ['cait', 1, 1, ['ballistic_weave']],
      ['dogmeat', 1, 5],
      ['mother-isolde', 2, 3, ['nuka_nuke']],
      ['kellogg', 3, 1, ['gauss_rifle']],
      ['maccready', 3, 5, ['combat_rifle']],
    ]),
  },
  {
    id: 'goodneighbor-after-dark',
    name: 'Goodneighbor After Dark',
    description: 'Lifesteal and field medicine face a four-caster Institute formation.',
    blueName: 'Goodneighbor Regulars',
    redName: 'Institute Expedition',
    blue: squad('blue', [
      ['zeek', 0, 3, ['power_armor', 'ballistic_weave']],
      ['hancock', 1, 2, ['nuka_nuke'], 1],
      ['fahrenheit', 1, 4, ['irradiated_blade']],
      ['irma', 2, 3, ['combat_medic']],
      ['magnolia', 3, 1, ['vats_module']],
      ['silver-shroud', 3, 5, ['combat_rifle']],
    ]),
    red: squad('red', [
      ['strong', 0, 2, ['power_armor']],
      ['cait', 0, 4, ['rad_suit']],
      ['virgil', 2, 1, ['vats_module']],
      ['shaun', 2, 5],
      ['dima', 3, 2, ['combat_medic']],
      ['jack-cabot', 3, 4, ['nuka_nuke']],
    ]),
  },
  {
    id: 'first-contact',
    name: 'First Contact',
    description: 'A small, affordable matchup for exploring positioning, stars, and your first item.',
    blueName: 'Vault Recon',
    redName: 'Roadside Ambush',
    blue: squad('blue', [
      ['sturges', 0, 3, ['scrap_metal'], 1],
      ['preston', 2, 2, ['fusion_cell'], 1],
      ['curie', 2, 4, ['stimpak'], 2],
      ['moira', 3, 3, ['nuka_quantum'], 1],
    ]),
    red: squad('red', [
      ['cait', 0, 3, ['fusion_cell'], 1],
      ['dogmeat', 1, 2, ['stimpak'], 1],
      ['maccready', 3, 1, ['fusion_cell'], 1],
      ['magnolia', 3, 5, ['nuka_quantum'], 1],
    ]),
  },
];

/** Return fresh arrays/items so editing a preset can never change the next load. */
export function cloneLabPreset(idOrPreset = BATTLE_LAB_PRESETS[0]) {
  const preset = typeof idOrPreset === 'string'
    ? BATTLE_LAB_PRESETS.find(entry => entry.id === idOrPreset)
    : idOrPreset;
  if (!preset) throw new Error('This matchup preset is unavailable.');
  return {
    ...preset,
    blue: preset.blue.map(unit => ({ ...unit, items: [...unit.items] })),
    red: preset.red.map(unit => ({ ...unit, items: [...unit.items] })),
  };
}
