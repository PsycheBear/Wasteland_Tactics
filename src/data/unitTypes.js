/**
 * Weapon type classification for all units — drives animation selection.
 * Categories: ballistic, energy, melee, explosive, healer, stealth
 */
export const WEAPON_TYPES = {
  // Cosmetic sound/VFX families only. Effective melee/ranged mode is carried
  // separately by the combat actor, including the three dual-range companions.
  cade: 'healer', curie: 'healer', dogmeat: 'melee', glory: 'ballistic',
  irma: 'healer', maccready: 'ballistic', magnolia: 'healer', moira: 'energy',
  preston: 'energy', ronnie: 'energy', sturges: 'melee', tom: 'melee',
  cait: 'melee', deacon: 'stealth', nick: 'ballistic', piper: 'ballistic',
  fahrenheit: 'ballistic', hancock: 'ballistic', ingram: 'healer',
  'mother-isolde': 'energy', pickman: 'melee', strong: 'melee', danse: 'energy',
  desdemona: 'ballistic', 'jack-cabot': 'energy', kellogg: 'ballistic',
  'madison-li': 'energy', 'sarah-lyon': 'energy', zeek: 'melee', cross: 'energy',
  dima: 'energy', maxson: 'energy', shaun: 'energy', 'silver-shroud': 'ballistic',
  'sole-survivor': 'ballistic', virgil: 'energy', 'x6-88': 'energy',
  deathclaw: 'melee', 'robot-dog': 'melee',
  // Existing saves and older replays can still contain these retired IDs.
  marcy: 'ballistic', codsworth: 'energy', wiseman: 'melee', liberty: 'explosive',
};

/** Get weapon type for a unit, defaults to 'ballistic' */
export const getWeaponType = (unitId, attackMode) => attackMode === 'melee' ? 'melee'
  : Object.hasOwn(WEAPON_TYPES, unitId) ? WEAPON_TYPES[unitId] : 'ballistic';

/** Animation color palette per weapon type */
export const WEAPON_COLORS = {
  ballistic:  { primary: '#ffcc44', secondary: '#ff9900', flash: '#ffffff', trail: '#ffaa00' },
  energy:     { primary: '#ff3333', secondary: '#ff6644', flash: '#ff8888', trail: '#ff4444' },
  melee:      { primary: '#ffffff', secondary: '#cccccc', flash: '#ffffff', trail: '#aaaaaa' },
  explosive:  { primary: '#ff6600', secondary: '#ff3300', flash: '#ffff00', trail: '#ff8800' },
  healer:     { primary: '#44ff88', secondary: '#22cc66', flash: '#88ffaa', trail: '#44ff44' },
  stealth:    { primary: '#aa66ff', secondary: '#8844dd', flash: '#cc88ff', trail: '#aa66ff' },
};

/** Idle animation class suffix per weapon type */
export const IDLE_CLASSES = {
  ballistic:  'wt-idle-aim',
  energy:     'wt-idle-energy',
  melee:      'wt-idle-ready',
  explosive:  'wt-idle-fidget',
  healer:     'wt-idle-heal',
  stealth:    'wt-idle-shimmer',
};
