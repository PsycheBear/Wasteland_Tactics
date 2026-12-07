// === ITEM SYSTEM ===
//
// All item icons render through GameIcon from `iconImg`. The legacy `icon`
// field (emoji fallback) is intentionally empty across the board because
// the project no longer uses emoji glyphs anywhere in the UI.
import { BASE } from '../baseUrl.js';
const itemIcon = id => `${BASE}/images/items/v14/${id}.webp`;
export const ITEM_COMPONENTS = {
  scrap_metal: { name: 'Scrap Metal', icon: '', iconImg: itemIcon('scrap_metal'), stat: 'def', value: 15, desc: '+15 DEF' },
  stimpak: { name: 'Stimpak', icon: '', iconImg: itemIcon('stimpak'), stat: 'hp', value: 200, desc: '+200 HP' },
  fusion_cell: { name: 'Fusion Core', icon: '', iconImg: itemIcon('fusion_cell'), stat: 'atk', value: 15, desc: '+15 ATK' },
  targeting_module: { name: 'Targeting Module', icon: '', iconImg: itemIcon('targeting_module'), stat: 'apGain', value: 0.15, desc: '+15% AP gain' },
  stealth_boy: { name: 'Stealth Boy', icon: '', iconImg: itemIcon('stealth_boy'), stat: 'dodge', value: 0.15, desc: '+15% dodge' },
  nuka_quantum: { name: 'Nuka-Cola Quantum', icon: '', iconImg: itemIcon('nuka_quantum'), stat: 'abilityPower', value: 0.2, desc: '+20% ability power' },
  // 7th component — opens 7 new recipe pairs (plasma_core + each existing comp + plasma_core+plasma_core).
  // Flavor: a glowing green plasma cell drop. Used by the extra items wired in below.
  plasma_core: { name: 'Plasma Core', icon: '', iconImg: itemIcon('plasma_core'), stat: 'abilityPower', value: 0.15, desc: '+15% ability power' },
};
export const ITEM_COMPONENT_KEYS = Object.keys(ITEM_COMPONENTS);

export const COMPLETED_ITEMS = {
  power_armor: { name: 'Power Armor Frame', icon: '', iconImg: itemIcon('power_armor'), recipe: ['scrap_metal', 'scrap_metal'], effects: { def: 40, damageReduction: 0.15 }, desc: '+40 DEF, 15% damage reduction' },
  super_stimpak: { name: 'Super Stimpak', icon: '', iconImg: itemIcon('super_stimpak'), recipe: ['stimpak', 'stimpak'], effects: { emergencyHeal: 0.25 }, desc: 'Heal 25% max HP when first below 50%' },
  gauss_rifle: { name: 'Gauss Rifle', icon: '', iconImg: itemIcon('gauss_rifle'), recipe: ['fusion_cell', 'fusion_cell'], effects: { atk: 35, defPierce: 0.5 }, desc: '+35 ATK, pierce 50% DEF' },
  vats_module: { name: 'V.A.T.S. Module', icon: '', iconImg: itemIcon('vats_module'), recipe: ['targeting_module', 'targeting_module'], effects: { startAp: 0.5, apGainBonus: 0.3 }, desc: 'Start 50% AP, +30% AP gain' },
  stealth_suit: { name: 'Chinese Stealth Suit', icon: '', iconImg: itemIcon('stealth_suit'), recipe: ['stealth_boy', 'stealth_boy'], effects: { dodge: 0.3, invisibleTicks: 6 }, desc: '30% dodge, invisible first 3s' },
  nuka_grenade: { name: 'Nuka Grenade', icon: '', iconImg: itemIcon('nuka_grenade'), recipe: ['nuka_quantum', 'fusion_cell'], effects: { abilitySplash: 0.25 }, desc: 'Ability deals 25% bonus AoE splash' },
  rad_suit: { name: 'Rad Resistance Suit', icon: '', iconImg: itemIcon('rad_suit'), recipe: ['stimpak', 'scrap_metal'], effects: { hp: 200, def: 20, poisonImmune: true }, desc: '+200 HP, +20 DEF, poison immune' },
  jet_injector: { name: 'Jet Injector', icon: '', iconImg: itemIcon('jet_injector'), recipe: ['nuka_quantum', 'stimpak'], effects: { abilityHeal: 0.15 }, desc: 'On ability cast, heal 15% max HP' },
  combat_rifle: { name: 'Combat Rifle', icon: '', iconImg: itemIcon('combat_rifle'), recipe: ['fusion_cell', 'targeting_module'], effects: { atk: 20, tripleHit: 3 }, desc: '+20 ATK, every 3rd attack deals 2x' },
  chameleon_armor: { name: 'Chameleon Armor', icon: '', iconImg: itemIcon('chameleon_armor'), recipe: ['stealth_boy', 'scrap_metal'], effects: { def: 20, dodge: 0.2 }, desc: '+20 DEF, 20% dodge' },
  // Full combination grid — every component pair produces an item
  nuka_nuke: { name: 'Nuka-Nuke Launcher', icon: '', iconImg: itemIcon('nuka_nuke'), recipe: ['nuka_quantum', 'nuka_quantum'], effects: { abilityPower: 0.45, burnOnAbility: 80 }, desc: '+45% ability power, ability burns for 80 dmg' },
  irradiated_blade: { name: 'Irradiated Blade', icon: '', iconImg: itemIcon('irradiated_blade'), recipe: ['nuka_quantum', 'scrap_metal'], effects: { def: 15, abilityPower: 0.15, poisonOnHit: 30 }, desc: '+15 DEF, +15% ability power, attacks poison for 30 dmg' },
  quantum_scope: { name: 'Quantum Scope', icon: '', iconImg: itemIcon('quantum_scope'), recipe: ['nuka_quantum', 'targeting_module'], effects: { abilityPower: 0.2, critOnAbility: 0.35 }, desc: '+20% ability power, 35% ability crit chance' },
  phantom_device: { name: 'Phantom Device', icon: '', iconImg: itemIcon('phantom_device'), recipe: ['nuka_quantum', 'stealth_boy'], effects: { abilityPower: 0.15, dodge: 0.15, invisOnAbility: 4 }, desc: '+15% AP, +15% dodge, invisible 2s after ability' },
  stim_rifle: { name: 'Medic\'s Rifle', icon: '', iconImg: itemIcon('stim_rifle'), recipe: ['stimpak', 'fusion_cell'], effects: { atk: 15, healOnKill: 150 }, desc: '+15 ATK, heal 150 HP on kill' },
  combat_medic: { name: 'Combat Medic Kit', icon: '', iconImg: itemIcon('combat_medic'), recipe: ['stimpak', 'targeting_module'], effects: { hp: 150, apGain: 0.1, healAllyOnAbility: 80 }, desc: '+150 HP, +10% AP gain, ability heals lowest ally 80' },
  cloak_stim: { name: 'Cloaked Stimpak', icon: '', iconImg: itemIcon('cloak_stim'), recipe: ['stimpak', 'stealth_boy'], effects: { hp: 150, dodge: 0.15, healOnDodge: 50 }, desc: '+150 HP, +15% dodge, heal 50 on dodge' },
  ballistic_weave: { name: 'Ballistic Weave', icon: '', iconImg: itemIcon('ballistic_weave'), recipe: ['scrap_metal', 'fusion_cell'], effects: { def: 20, atk: 15, reflectDamage: 0.1 }, desc: '+20 DEF, +15 ATK, reflect 10% damage' },
  fortified_helm: { name: 'Fortified Helm', icon: '', iconImg: itemIcon('fortified_helm'), recipe: ['scrap_metal', 'targeting_module'], effects: { def: 20, apGain: 0.1, stunResist: true }, desc: '+20 DEF, +10% AP gain, stun immune' },
  infiltrator_kit: { name: 'Infiltrator\'s Kit', icon: '', iconImg: itemIcon('infiltrator_kit'), recipe: ['targeting_module', 'stealth_boy'], effects: { apGain: 0.1, dodge: 0.15, bonusDmgFromStealth: 0.3 }, desc: '+10% AP gain, +15% dodge, +30% dmg from stealth' },
  laser_sight: { name: 'Laser Sight Barrel', icon: '', iconImg: itemIcon('laser_sight'), recipe: ['fusion_cell', 'stealth_boy'], effects: { atk: 15, dodge: 0.1, critChance: 0.2 }, desc: '+15 ATK, +10% dodge, +20% crit chance' },
  // plasma_core recipes — the 7th component opens these pairs with no collisions
  plasma_cleaver: { name: 'Plasma Cleaver', icon: '', iconImg: itemIcon('plasma_cleaver'), recipe: ['plasma_core', 'plasma_core'], effects: { atk: 30, critChance: 0.2, critMult: 0.5 }, desc: '+30 ATK, +20% crit chance, +50% crit damage' },
  bottle_cap_mine: { name: 'Bottle Cap Mine', icon: '', iconImg: itemIcon('bottle_cap_mine'), recipe: ['plasma_core', 'fusion_cell'], effects: { aoeOnDeath: 250, abilityPower: 0.15 }, desc: 'On death, explode for 250 AoE damage; +15% ability power' },
  rad_hardened_plating: { name: 'Rad-Hardened Plating', icon: '', iconImg: itemIcon('rad_hardened_plating'), recipe: ['plasma_core', 'scrap_metal'], effects: { hp: 150, def: 25, poisonImmune: true, regenPerTick: 0.02 }, desc: '+150 HP, +25 DEF, poison immune, regen 2% max HP/4s' },
  t_60_power_helmet: { name: 'T-60 Power Helmet', icon: '', iconImg: itemIcon('t_60_power_helmet'), recipe: ['plasma_core', 'targeting_module'], effects: { hp: 150, def: 15, apGain: 0.1, stunResist: true }, desc: '+150 HP, +15 DEF, +10% AP gain, stun immune' },
};

export const findCompletedItem = (comp1, comp2) => {
  return Object.entries(COMPLETED_ITEMS).find(([key, item]) => {
    const r = item.recipe;
    return (r[0] === comp1 && r[1] === comp2) || (r[0] === comp2 && r[1] === comp1);
  });
};

export const getRandomComponent = () => ITEM_COMPONENT_KEYS[Math.floor(Math.random() * ITEM_COMPONENT_KEYS.length)];
