import { UNIT_DATABASE } from '../data/units.js';
import { TRAITS } from '../data/traits.js';
import { ITEM_COMPONENTS, COMPLETED_ITEMS } from '../data/items.js';
import { FO4_COMPANIONS } from '../data/fo4Companions.js';
import { COMBAT_RULES_VERSION, COMBAT_STEP_SECONDS, getStarMultiplier, mitigateDamage, gainMana, getCombatTiming, createCombatClock, advanceCombatClock, beginAttackWindup, finishAttackWindup, beginCastTiming, finishCastTiming } from './combatRules.js';

export const LAB_BOARD_ROWS = 4;
export const LAB_BOARD_COLS = 7;
export const LAB_ENGINE_LIMITS = [
  'Experimental model: win rates describe these simulated fights, not calibrated campaign predictions.',
  'Uses the shared roster, item stats and trait thresholds. Campaign augments, bosses and permanent round growth are excluded.',
  'Windup, delayed repeatable casts, mitigation and mana policies share campaign rules. Ability handlers and secondary passives remain approximate; campaign and lab use different simulation steps.',
];

const STEP = COMBAT_STEP_SECONDS;
const TOTAL_ROWS = LAB_BOARD_ROWS * 2;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const finite = (value, fallback) => Number.isFinite(Number(value)) ? Number(value) : fallback;
const alive = unit => unit.hp > 0;
const cellKey = unit => unit.row * LAB_BOARD_COLS + unit.col;
const round = value => Math.round(value * 10) / 10;

// Local row zero is the front line on both editable boards. Replay positions
// use one connected odd-row-offset hex board: red 0..3, blue 4..7.
const globalRow = (side, row) => side === 'red' ? 3 - row : 4 + row;
const neighbors = ({ row, col }) => {
  const offset = row % 2;
  return [
    [row, col - 1], [row, col + 1],
    [row - 1, col - 1 + offset], [row - 1, col + offset],
    [row + 1, col - 1 + offset], [row + 1, col + offset],
  ].filter(([r, c]) => r >= 0 && r < TOTAL_ROWS && c >= 0 && c < LAB_BOARD_COLS)
    .map(([r, c]) => ({ row: r, col: c }));
};
export const labHexDistance = (a, b) => {
  const ax = a.col - (a.row - (a.row & 1)) / 2;
  const bx = b.col - (b.row - (b.row & 1)) / 2;
  return (Math.abs(ax - bx) + Math.abs(a.row - b.row) + Math.abs(ax + a.row - bx - b.row)) / 2;
};

// Per-run PRNG; never replaces Math.random or mutates campaign state.
const seededRandom = seed => {
  let state = 2166136261;
  for (const char of String(seed)) state = Math.imul(state ^ char.charCodeAt(0), 16777619);
  return () => {
    state += 0x6D2B79F5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
};
const shuffle = (list, random) => {
  const result = [...list];
  for (let index = result.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
};

export function getLabTraits(squad = []) {
  const counts = {};
  const seen = new Set();
  for (const entry of Array.isArray(squad) ? squad : []) {
    const id = entry?.unitId || entry?.id;
    if (!Object.hasOwn(UNIT_DATABASE, id) || seen.has(id)) continue;
    seen.add(id);
    for (const trait of UNIT_DATABASE[id].traits) counts[trait] = (counts[trait] || 0) + 1;
  }
  return Object.entries(counts).map(([id, count]) => {
    const definition = TRAITS[id];
    const thresholds = Object.keys(definition.bonuses).map(Number).sort((a, b) => a - b);
    const tier = thresholds.filter(threshold => threshold <= count).at(-1) || 0;
    return {
      id, name: definition.name, color: definition.color, iconImg: definition.iconImg,
      count, tier, active: tier > 0, next: thresholds.find(threshold => threshold > count) || null,
      thresholds, description: tier ? definition.bonuses[tier] : definition.bonuses[thresholds[0]],
      effect: definition.effect(count),
    };
  }).sort((a, b) => Number(b.active) - Number(a.active) || b.count - a.count || a.name.localeCompare(b.name));
}

function materialize(squad, side, random, warnings) {
  const occupied = new Set();
  const ids = new Set();
  const result = [];
  for (let index = 0; index < (Array.isArray(squad) ? squad.length : 0); index++) {
    const entry = squad[index];
    if (!entry) continue;
    const id = entry.unitId || entry.id;
    const definition = Object.hasOwn(UNIT_DATABASE, id) ? UNIT_DATABASE[id] : null;
    if (!definition) { warnings.push(`Unknown unit ${String(id)} omitted.`); continue; }
    const localRow = Math.trunc(finite(entry.row, Math.floor(finite(entry.position, index) / LAB_BOARD_COLS)));
    const col = Math.trunc(finite(entry.col, finite(entry.position, index) % LAB_BOARD_COLS));
    if (localRow < 0 || localRow >= LAB_BOARD_ROWS || col < 0 || col >= LAB_BOARD_COLS || occupied.has(localRow * 7 + col)) {
      warnings.push(`${definition.name} has an invalid or occupied hex and was omitted.`);
      continue;
    }
    occupied.add(localRow * 7 + col);
    const suppliedUid = entry.unitId ? String(entry.id || `${side}-${index}`) : `${side}-${index}`;
    // The side prefix guarantees a copied board cannot collide with its rival.
    let uid = `${side}:${suppliedUid}`;
    while (ids.has(uid)) uid += `-${index}`;
    ids.add(uid);
    const stars = definition.notStarUpgradable ? 1 : clamp(Math.trunc(finite(entry.stars, 1)), 1, 3);
    const starMult = getStarMultiplier(stars);
    const items = (Array.isArray(entry.items) ? entry.items : []).slice(0, 3)
      .map(item => typeof item === 'string' ? item : item?.id)
      .filter(item => Object.hasOwn(COMPLETED_ITEMS, item) || Object.hasOwn(ITEM_COMPONENTS, item));
    const effects = {};
    for (const id of items) {
      const item = COMPLETED_ITEMS[id];
      const values = item ? item.effects : { [ITEM_COMPONENTS[id].stat]: ITEM_COMPONENTS[id].value };
      for (const [key, value] of Object.entries(values)) {
        effects[key] = typeof value === 'boolean' ? value : (effects[key] || 0) + value;
      }
    }
    const range = definition.range === 'dual' && localRow < 2 ? 1 : definition.attackRange;
    const maxHp = definition.hp * starMult + (effects.hp || 0);
    result.push({
      uid, instanceId: suppliedUid, id, side, stars, items, starMult, definition, effects,
      row: globalRow(side, localRow), col, localRow,
      hp: maxHp, maxHp, atk: definition.atk * starMult + (effects.atk || 0),
      def: definition.def + (effects.def || 0), range, attackSpeed: definition.attackSpeed,
      ap: (effects.startAp || 0) * definition.apMax, apMax: definition.apMax,
      apGain: definition.apGain * (1 + (effects.apGain || 0) + (effects.apGainBonus || 0)),
      apOnHit: definition.apOnHit, abilityMult: 1 + (effects.abilityPower || 0),
      dodge: effects.dodge || 0, critChance: 0.1 + (effects.critChance || 0),
      critMult: 1.5 + (effects.critMult || 0), shield: 0,
      clock: createCombatClock(), timing: getCombatTiming({ ...definition, attackRange: range }), pendingCast: false,
      nextMove: 0, attackCount: 0,
      stunUntil: 0, silenceUntil: 0, charmUntil: 0, invisibleUntil: (effects.invisibleTicks || 0) * 0.5,
      buffUntil: 0, buffAtk: 1, buffDef: 0, buffSpeedUntil: 0, shredUntil: 0, markUntil: 0,
      debuffs: [], revived: false, emergencyUsed: false, passiveRevived: false,
      physical: 0, magic: 0, true: 0, healing: 0, tanking: 0, kills: 0, casts: 0,
      action: 'ready', targetUid: null, traits: {},
    });
  }
  const traits = Object.fromEntries(getLabTraits(result.map(unit => ({ unitId: unit.id }))).map(trait => [trait.id, trait.effect]));
  for (const unit of result) {
    for (const id of unit.definition.traits) {
      for (const [key, value] of Object.entries(traits[id] || {})) {
        if (typeof value === 'boolean') unit.traits[key] = Boolean(unit.traits[key] || value);
        else if (typeof value !== 'number') unit.traits[key] = value;
        else if (['hpMult', 'atkMult', 'abilityMult', 'rangeMult'].includes(key)) unit.traits[key] = (unit.traits[key] || 1) * value;
        else if (key === 'critMult') unit.traits[key] = Math.max(unit.traits[key] || 1.5, value);
        else unit.traits[key] = (unit.traits[key] || 0) + value;
      }
    }
    const t = unit.traits;
    unit.maxHp *= t.hpMult || 1;
    unit.hp = unit.maxHp;
    unit.atk *= t.atkMult || 1;
    unit.def += t.defAdd || 0;
    unit.abilityMult *= t.abilityMult || 1;
    unit.dodge += t.dodgeChance || 0;
    unit.critMult = Math.max(unit.critMult, t.critMult || 1.5);
    unit.range *= t.rangeMult || 1;
    unit.ap = Math.min(unit.apMax, unit.ap + (t.startAp || 0) * unit.apMax);
    unit.invisibleUntil = Math.max(unit.invisibleUntil, t.stealthStart || 0);
    if (traits.brotherhood?.teamShield) unit.shield += traits.brotherhood.teamShield;
    const adjacentMinuteman = result.some(ally => ally.uid !== unit.uid && ally.definition.faction === 'minutemen' && labHexDistance(ally, unit) <= 1);
    if (adjacentMinuteman) {
      unit.atk += traits.minutemen?.adjAtkAdd || 0;
      unit.attackSpeed *= 1 + (traits.minutemen?.adjAtkSpeed || 0);
    }
    if (result.some(ally => ally.id === 'preston')) unit.ap += unit.apMax * 0.2;
    if (result.some(ally => ally.id === 'magnolia')) unit.ap += unit.apMax * 0.1;
    if (result.some(ally => ally.id === 'piper')) unit.critChance += 0.15;
    if (result.some(ally => ally.id === 'ronnie')) unit.def += 5;
    if (result.some(ally => ally.id === 'madison-li')) unit.abilityMult *= 1.15;
    if (unit.definition.faction === 'brotherhood') {
      if (result.some(ally => ally.id === 'maxson')) unit.atk *= 1.2;
      if (result.some(ally => ally.id === 'sarah-lyon')) unit.def *= 1.15;
    }
    if (unit.definition.faction === 'railroad') {
      if (result.some(ally => ally.id === 'tom')) unit.dodge += 0.1;
      if (result.some(ally => ally.id === 'desdemona')) unit.dodge += 0.2;
    }
    if (unit.definition.faction === 'institute' && result.some(ally => ally.id === 'shaun')) unit.apGain *= 1.3;
    if (unit.definition.role === 'caster' && result.some(ally => ally.id === 'virgil')) unit.apMax *= 0.75;
    if (unit.id === 'deacon') unit.ap += unit.apMax * 0.5;
    if (unit.id === 'sole-survivor') {
      const companions = result.filter(ally => FO4_COMPANIONS.includes(ally.id) && labHexDistance(ally, unit) <= 1).length;
      unit.atk *= 1 + companions * 0.08;
      unit.apGain *= 1 + companions * 0.08;
    }
    unit.ap = Math.min(unit.ap, unit.apMax);
  }
  return result;
}

/** Pure deterministic combat. Input squads and shared roster data are never mutated. */
export function simulateBattle(blue = [], red = [], options = {}) {
  const seed = options.seed ?? 1;
  const random = seededRandom(seed);
  const benchmark = options.benchmark || null;
  const maxTime = Math.round(Math.floor((clamp(finite(benchmark?.duration ?? options.maxTime, 60), STEP, 120) + 1e-9) / STEP) * STEP * 100) / 100;
  const capture = options.captureReplay !== false;
  const warnings = [];
  const units = [...materialize(blue, 'blue', random, warnings), ...materialize(red, 'red', random, warnings)];
  if (benchmark) {
    const target = benchmark.target || {};
    const count = clamp(Math.trunc(finite(target.count, 1)), 1, 8);
    const dummyEntries = Array.from({ length: count }, (_, index) => ({ unitId: 'cade', id: `dummy-${index}`, row: Math.floor(index / 7), col: index % 7, stars: 1, items: [] }));
    const dummies = materialize(dummyEntries, 'red', random, warnings);
    dummies.forEach(dummy => Object.assign(dummy, {
      id: 'target-dummy', isDummy: true, hp: clamp(finite(target.hp, 1800), 1, 1000000),
      maxHp: clamp(finite(target.hp, 1800), 1, 1000000), def: clamp(finite(target.def, 60), 0, 1000),
      energyResist: clamp(finite(target.energyResist, 0), 0, 0.9),
      traits: {}, effects: {}, items: [], ap: 0, apMax: 0, shield: 0, dodge: 0,
    }));
    units.push(...dummies);
  }
  const frames = [];
  const events = [];
  let time = 0;
  let summonCounter = 0;
  const record = (type, source, target, amount, label) => {
    if (capture) events.push({ time, type, sourceUid: source?.uid, targetUid: target?.uid, amount: Math.round((amount || 0) * 10000) / 10000, label });
  };
  const friends = unit => units.filter(other => other.side === unit.side && alive(other));
  const enemies = unit => units.filter(other => other.side !== unit.side && alive(other));
  const owner = unit => unit.owner || unit;
  const heal = (source, target, amount) => {
    if (!target || !alive(target)) return;
    const actual = Math.max(0, Math.min(target.maxHp - target.hp, amount));
    target.hp += actual;
    owner(source).healing += actual;
    if (actual > 0) record('heal', source, target, actual);
  };
  const relocate = target => {
    const occupied = new Set(units.filter(other => other !== target && alive(other)).map(cellKey));
    if (!occupied.has(cellKey(target))) return true;
    const queue = [target];
    const visited = new Set([cellKey(target)]);
    for (let index = 0; index < queue.length; index++) {
      for (const cell of neighbors(queue[index])) {
        const key = cellKey(cell);
        if (visited.has(key)) continue;
        visited.add(key);
        if (!occupied.has(key)) { target.row = cell.row; target.col = cell.col; return true; }
        queue.push(cell);
      }
    }
    return false;
  };
  const revive = (source, target, fraction) => {
    if (!target || alive(target) || !relocate(target)) return;
    target.hp = target.maxHp * fraction;
    target.stunUntil = target.silenceUntil = target.charmUntil = 0;
    target.debuffs = [];
    target.action = 'revive';
    target.clock = createCombatClock(time);
    target.pendingCast = false;
    owner(source).healing += target.hp;
    record('revive', source, target, target.hp);
  };
  const crowdControl = (target, type, duration) => {
    if (!target || target.id === 'strong' || target.traits.ccImmune || (type === 'stunUntil' && target.effects.stunResist)) return;
    target[type] = Math.max(target[type], time + duration);
  };
  const damage = (source, target, amount, type = 'physical', isAttack = false, reflected = false, grantsMana = true) => {
    if (!target || !alive(target) || amount <= 0) return 0;
    if (isAttack && random() < clamp(target.dodge, 0, 0.8)) {
      target.action = 'dodge';
      heal(target, target, target.effects.healOnDodge || 0);
      record('dodge', source, target);
      return 0;
    }
    const armor = (target.def + (target.buffUntil > time ? target.buffDef : 0)) * (target.shredUntil > time ? 0.5 : 1);
    const moiraResist = friends(target).some(ally => ally.id === 'moira') ? 0.15 : 0;
    let value = mitigateDamage(amount, {
      type, defense: armor, armorPierce: (source.effects.defPierce || 0) + (source.traits.armorPierce || 0),
      energyResist: target.energyResist || target.traits.abilityResist || 0,
      damageReduction: 1 - (1 - clamp((target.effects.damageReduction || 0) + (target.id === 'glory' && target.hp / target.maxHp > 0.6 ? 0.1 : 0), 0, 0.8)) * (1 - moiraResist),
    });
    if (target.markUntil > time) value *= source.id === 'x6-88' ? 1.5 : 1.3;
    if (!benchmark && time >= 45) value *= 1 + (time - 45) * 0.08; // Overtime ends healer stalemates.
    const actual = target.isDummy ? Math.max(0, value) : Math.min(target.hp + target.shield, Math.max(0, value));
    const absorbed = Math.min(target.shield, actual);
    target.shield -= absorbed;
    target.hp = target.isDummy ? target.maxHp : Math.max(0, target.hp - (actual - absorbed));
    owner(source)[type] += actual;
    owner(target).tanking += actual;
    target.ap = gainMana(target.ap, target.apMax, target.apOnHit, { kind: grantsMana ? 'hit' : reflected ? 'reflection' : 'dot', time, lockedUntil: target.clock.manaLockedUntil });
    record(type, source, target, actual);
    if (!reflected && alive(source)) {
      heal(source, source, actual * (source.traits.lifesteal || 0));
      const reflect = (target.effects.reflectDamage || 0) + (target.traits.reflectDamage || 0);
      if (reflect > 0) damage(target, source, actual * reflect, 'true', false, true, false);
    }
    if (!alive(target)) {
      owner(source).kills++;
      target.action = 'death';
      record('death', source, target);
      heal(source, source, source.effects.healOnKill || 0);
      if (source.id === 'deathclaw') source.atk *= 1.25;
      if (source.id === 'strong' && alive(source)) { source.maxHp *= 1.05; source.hp = Math.min(source.maxHp, source.hp + source.maxHp * 0.05); }
      if (source.id === 'hancock') friends(source).forEach(ally => heal(source, ally, ally.maxHp * 0.1));
      if (target.effects.aoeOnDeath && !target.exploded) {
        target.exploded = true;
        enemies(target).filter(enemy => labHexDistance(target, enemy) <= 2)
          .forEach(enemy => damage(target, enemy, target.effects.aoeOnDeath, 'magic'));
      }
      if (!target.revived && (target.traits.revive || target.id === 'kellogg')) {
        target.revived = true;
        revive(target, target, target.id === 'kellogg' ? 0.3 : 0.5);
      }
    } else if (target.hp < target.maxHp * 0.5 && target.effects.emergencyHeal && !target.emergencyUsed) {
      target.emergencyUsed = true;
      heal(target, target, target.maxHp * target.effects.emergencyHeal);
    }
    return actual;
  };
  const dot = (source, target, total, duration, type = 'magic', poison = false) => {
    if (target && !(poison && target.effects.poisonImmune)) target.debuffs.push({ source, end: time + duration, perSecond: total / duration, type });
  };
  const weakest = list => [...list].sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
  const strongest = list => [...list].sort((a, b) => b.atk - a.atk)[0];
  const byDistance = (source, list) => shuffle(list, random).sort((a, b) => labHexDistance(source, a) - labHexDistance(source, b));
  const buff = (target, duration, atk = 1, defense = 0) => {
    target.buffUntil = time + duration;
    target.buffAtk = atk;
    target.buffDef = defense;
  };
  const cast = unit => {
    const allies = friends(unit);
    const foes = enemies(unit);
    if (!foes.length) return;
    const near = byDistance(unit, foes);
    const target = near[0];
    const scale = unit.stars * unit.abilityMult;
    let hitTargets = [];
    const hit = (enemy, value, type = 'magic') => {
      if (!enemy) return;
      hitTargets.push(enemy);
      const crit = random() < (unit.effects.critOnAbility || 0) ? unit.critMult : 1;
      damage(unit, enemy, value * crit, type);
    };
    unit.ap = 0;
    unit.casts++;
    unit.action = 'ability';
    unit.targetUid = target.uid;
    record('ability', unit, target, 0, unit.definition.ability);
    switch (unit.id) {
      case 'preston': allies.forEach(ally => buff(ally, 4, 1 + 0.2 * scale)); break;
      case 'cade': case 'sturges': {
        const ally = weakest(allies);
        heal(unit, ally, (unit.id === 'cade' ? 120 : 100) * scale);
        buff(ally, 4, 1, 10);
        break;
      }
      case 'curie': allies.forEach(ally => { heal(unit, ally, 80 * scale); ally.buffSpeedUntil = time + 3; }); break;
      case 'irma': [...allies].sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp).slice(0, 2).forEach(ally => heal(unit, ally, 90 * scale)); break;
      case 'silver-shroud':
        allies.forEach(ally => { heal(unit, ally, 200 * scale); buff(ally, 5, 1.2); });
        if (!unit.passiveRevived) {
          const dead = units.filter(ally => ally.side === unit.side && !alive(ally) && !ally.summoned);
          if (dead.length) { dead.forEach(ally => revive(unit, ally, 0.3)); unit.passiveRevived = true; }
        }
        break;
      case 'ingram': {
        const ally = weakest(allies);
        ally.shield += 200 * scale;
        buff(ally, 5, 1, ally.def * 0.3);
        if (!unit.passiveRevived) {
          const dead = units.find(other => other.side === unit.side && !alive(other) && !other.summoned);
          if (dead) { revive(unit, dead, 0.35); unit.passiveRevived = true; }
        }
        break;
      }
      case 'dima': {
        const dead = units.filter(other => other.side === unit.side && !alive(other) && !other.summoned).slice(0, 2);
        if (dead.length) dead.forEach(ally => { revive(unit, ally, Math.min(0.8, 0.4 * unit.abilityMult)); ally.ap = ally.apMax; });
        else heal(unit, weakest(allies), 120 * scale);
        break;
      }
      case 'cait': buff(unit, 5, 1 + 0.3 * unit.abilityMult, -unit.def * 0.1); break;
      case 'strong': buff(unit, 6, 1 + 0.5 * unit.abilityMult); unit.shield += 200 * scale; break;
      case 'dogmeat': case 'robot-dog':
        [...foes].sort((a, b) => b.atk - a.atk).slice(0, unit.id === 'robot-dog' ? 2 : 1)
          .forEach(enemy => { hit(enemy, unit.atk * unit.abilityMult, 'physical'); crowdControl(enemy, 'stunUntil', 2.5); });
        break;
      case 'nick': crowdControl(strongest(foes), 'silenceUntil', 6); break;
      case 'magnolia': case 'jack-cabot':
        [...foes].sort((a, b) => b.atk - a.atk).slice(0, unit.id === 'jack-cabot' ? 2 : 1)
          .forEach(enemy => crowdControl(enemy, 'charmUntil', unit.id === 'jack-cabot' ? 5 : 4));
        break;
      case 'piper': [...foes].sort((a, b) => b.def - a.def)[0].shredUntil = time + 5; break;
      case 'moira': near.slice(0, 2).forEach(enemy => dot(unit, enemy, 80 * scale, 4, 'magic', true)); break;
      case 'glory': near.slice(0, 4).forEach(enemy => hit(enemy, 70 * scale)); break;
      case 'danse': foes.forEach(enemy => hit(enemy, 150 * scale)); break;
      case 'hancock': foes.forEach(enemy => hit(enemy, 150 * scale)); break;
      case 'fahrenheit': near.slice(0, 3).forEach(enemy => { hit(enemy, 100 * scale); dot(unit, enemy, 50 * scale, 3); }); break;
      case 'mother-isolde': near.slice(0, 3).forEach(enemy => hit(enemy, 130 * scale)); break;
      case 'madison-li': near.slice(0, 3).forEach(enemy => hit(enemy, 180 * scale)); break;
      case 'maxson': shuffle(foes, random).slice(0, 3).forEach(enemy => hit(enemy, 250 * scale)); break;
      case 'kellogg': near.slice(0, 2).forEach(enemy => { hit(enemy, 150 * scale); crowdControl(enemy, 'stunUntil', 3); }); break;
      case 'maccready': hit(weakest(foes), unit.atk * 4 * unit.abilityMult, 'physical'); break;
      case 'ronnie': hit([...foes].sort((a, b) => b.hp - a.hp)[0], unit.atk * 3 * unit.abilityMult); break;
      case 'tom': { const enemy = strongest(foes); hit(enemy, unit.atk * 2.5 * unit.abilityMult, 'physical'); enemy.markUntil = time + 5; break; }
      case 'pickman': { const enemy = [...foes].sort((a, b) => b.hp - a.hp)[0]; hit(enemy, unit.atk * 4 * unit.abilityMult, 'physical'); dot(unit, enemy, 80 * scale, 4, 'true'); break; }
      case 'deathclaw': hit(strongest(foes), unit.atk * 3 * unit.abilityMult, 'true'); break;
      case 'x6-88': hit(weakest(foes), unit.atk * 5 * unit.abilityMult, 'true'); break;
      case 'sole-survivor': { const enemy = strongest(foes); for (let i = 0; i < 4; i++) hit(enemy, unit.atk * 1.5 * unit.abilityMult, 'physical'); break; }
      case 'sarah-lyon': { const enemy = strongest(foes); hit(enemy, 250 * scale); crowdControl(enemy, 'stunUntil', 3); break; }
      case 'zeek': hit(target, unit.atk * 3 * unit.abilityMult, 'physical'); crowdControl(target, 'stunUntil', 2); break;
      case 'cross': hit(target, 300 * scale); allies.filter(ally => labHexDistance(unit, ally) <= 2).forEach(ally => buff(ally, 6, 1, ally.def * 0.2)); break;
      case 'deacon': unit.invisibleUntil = time + 3; hit(foes[Math.floor(random() * foes.length)], unit.atk * 2 * unit.abilityMult, 'physical'); break;
      case 'desdemona': allies.forEach(ally => { ally.invisibleUntil = time + 4; ally.ap = Math.min(ally.apMax, ally.ap + ally.apMax * 0.5); }); break;
      case 'virgil': { const enemy = strongest(foes); enemy.shredUntil = time + 6; hit(enemy, Math.max(0, enemy.hp - 350 * unit.starMult) * 0.5); break; }
      case 'shaun': {
        const existing = units.filter(other => other.owner === unit && alive(other));
        for (let index = existing.length; index < 2; index++) {
          const summon = {
            ...unit, uid: `${unit.uid}:synth-${++summonCounter}`, id: 'shaun', summoned: true, owner: unit,
            hp: 300 * unit.stars, maxHp: 300 * unit.stars, atk: 35 * unit.stars,
            def: 20, range: 2, attackSpeed: 1, ap: 0, apMax: Infinity,
            effects: {}, traits: {}, debuffs: [], shield: 0, expiresAt: time + 8,
            action: 'ready', targetUid: null, clock: createCombatClock(time), timing: getCombatTiming({ range: 'ranged' }), pendingCast: false,
          };
          if (relocate(summon)) units.push(summon);
        }
        break;
      }
      default: hit(target, unit.atk * 2 * unit.abilityMult);
    }
    for (const enemy of new Set(hitTargets)) {
      if (unit.effects.burnOnAbility) dot(unit, enemy, unit.effects.burnOnAbility, 4);
      if (unit.traits.abilityBurn) dot(unit, enemy, unit.traits.abilityBurn.dmg * 4, 4);
    }
    if (hitTargets.length && unit.effects.abilitySplash) {
      near.filter(enemy => !hitTargets.includes(enemy)).slice(0, 2)
        .forEach(enemy => damage(unit, enemy, unit.atk * 2 * unit.abilityMult * unit.effects.abilitySplash, 'magic'));
    }
    if (hitTargets.length && unit.traits.abilityChain) {
      const next = near.find(enemy => !hitTargets.includes(enemy));
      if (next) damage(unit, next, unit.atk * 2 * unit.abilityMult * unit.traits.abilityChain, 'magic');
    }
    heal(unit, unit, unit.maxHp * (unit.effects.abilityHeal || 0));
    heal(unit, weakest(friends(unit)), unit.effects.healAllyOnAbility || 0);
    if (unit.effects.invisOnAbility) unit.invisibleUntil = time + unit.effects.invisOnAbility * 0.5;
  };
  const snapshot = () => {
    if (!capture) return;
    frames.push({ time, units: units.map(unit => ({
      uid: unit.uid, instanceId: unit.instanceId, id: unit.id, side: unit.side, stars: unit.stars,
      row: unit.row, col: unit.col, hp: round(unit.hp), maxHp: round(unit.maxHp),
      ap: round(unit.ap), apMax: Number.isFinite(unit.apMax) ? unit.apMax : 100,
      shield: round(unit.shield), alive: alive(unit), summoned: Boolean(unit.summoned),
      attackSpeed: unit.attackSpeed * (unit.buffSpeedUntil > time ? 1.15 : 1) * (unit.id === 'cait' && unit.hp / unit.maxHp < 0.3 ? 2 : 1),
      attackMode: unit.range <= 1 ? 'melee' : 'ranged', attackRange: unit.range,
      attackProgress: round(unit.clock.attackProgress), windupRemaining: Math.max(0, (unit.clock.windupUntil || 0) - time),
      castRemaining: Math.max(0, unit.clock.castUntil - time), manaLocked: time < unit.clock.manaLockedUntil,
      recoveryRemaining: Math.max(0, unit.clock.recoveryUntil - time),
      action: !alive(unit) ? 'death' : unit.stunUntil > time ? 'stunned' : unit.pendingCast ? 'casting' : unit.clock.windupUntil !== null ? 'windup' : unit.action,
      targetUid: unit.targetUid,
    })) });
  };
  snapshot();
  const hasBothTeams = () => units.some(unit => unit.side === 'blue' && alive(unit)) && units.some(unit => unit.side === 'red' && alive(unit));
  for (let tick = 1; tick <= Math.floor(maxTime / STEP) && hasBothTeams(); tick++) {
    time = Math.round(tick * STEP * 100) / 100;
    for (const unit of units.filter(alive)) {
      unit.action = 'ready';
      const speed = unit.attackSpeed * (unit.buffSpeedUntil > time ? 1.15 : 1) * (unit.id === 'cait' && unit.hp / unit.maxHp < 0.3 ? 2 : 1);
      unit.clock = advanceCombatClock(unit.clock, time, speed, unit.stunUntil > time);
      if (unit.expiresAt && time >= unit.expiresAt) { unit.hp = 0; continue; }
      for (const debuff of unit.debuffs) if (debuff.end >= time) damage(debuff.source, unit, debuff.perSecond * STEP, debuff.type, false, false, false);
      unit.debuffs = unit.debuffs.filter(debuff => debuff.end > time);
      if (tick % Math.round(4 / STEP) === 0 && alive(unit)) {
        heal(unit, unit, unit.maxHp * ((unit.traits.ghoulRegen || 0) + (unit.effects.regenPerTick || 0)));
        if (unit.traits.healTick) { const ally = weakest(friends(unit)); heal(unit, ally, ally.maxHp * unit.traits.healTick); }
        if (unit.id === 'irma') friends(unit).filter(ally => labHexDistance(unit, ally) <= 2).forEach(ally => heal(unit, ally, ally.maxHp * 0.02));
      }
    }
    for (const unit of shuffle(units.filter(alive), random)) {
      if (!alive(unit) || !hasBothTeams()) continue;
      if (unit.isDummy) continue;
      if (unit.stunUntil > time) continue;
      if (unit.pendingCast) {
        if (time + 1e-9 >= unit.clock.castUntil) {
          unit.pendingCast = false;
          cast(unit);
          unit.clock = finishCastTiming(unit.clock, time);
        }
        continue;
      }
      if (time + 1e-9 < unit.clock.recoveryUntil) continue;
      if (!unit.summoned && unit.ap >= unit.apMax && unit.clock.windupUntil === null && unit.silenceUntil <= time && unit.charmUntil <= time) {
        unit.clock = beginCastTiming(unit.clock, time, unit.timing);
        unit.pendingCast = true;
        unit.ap = 0;
        unit.action = 'casting';
        record('cast-start', unit, null, 0, unit.definition.ability);
        continue;
      }
      const foeList = unit.charmUntil > time ? friends(unit).filter(other => other !== unit) : enemies(unit);
      const visible = foeList.filter(foe => foe.invisibleUntil <= time);
      // A full-stealth team can still be approached, but cannot be attacked.
      const choices = byDistance(unit, visible.length ? visible : foeList);
      const taunt = choices.find(foe => foe.traits.taunt && labHexDistance(unit, foe) <= 1);
      let target = taunt || choices.find(foe => foe.uid === unit.targetUid && labHexDistance(unit, foe) <= unit.range) || choices[0];
      if (!target) continue;
      unit.targetUid = target.uid;
      if (!benchmark && labHexDistance(unit, target) > unit.range && time >= unit.nextMove) {
        const occupied = new Set(units.filter(other => other !== unit && alive(other)).map(cellKey));
        const visited = new Set([cellKey(unit)]);
        const queue = [{ row: unit.row, col: unit.col, first: null }];
        let move = null;
        // Find a reachable firing hex, routing around allies and enemies.
        for (let index = 0; index < queue.length && !move; index++) {
          const cell = queue[index];
          if (cell.first && labHexDistance(cell, target) <= unit.range) { move = cell.first; break; }
          const next = shuffle(neighbors(cell), random).sort((a, b) => labHexDistance(a, target) - labHexDistance(b, target));
          for (const other of next) {
            const key = cellKey(other);
            if (visited.has(key) || occupied.has(key)) continue;
            visited.add(key);
            queue.push({ ...other, first: cell.first || other });
          }
        }
        // If a melee target is surrounded, engage the nearest reachable foe.
        if (!move && choices.length > 1) {
          const alternate = choices.find(foe => labHexDistance(unit, foe) <= unit.range);
          if (alternate) { target = alternate; unit.targetUid = alternate.uid; }
        }
        if (move) { unit.row = move.row; unit.col = move.col; unit.action = 'move'; }
        unit.nextMove = time + 0.5;
      }
      if (target.invisibleUntil > time || (!benchmark && labHexDistance(unit, target) > unit.range)) continue;
      if (unit.clock.windupUntil === null) {
        const before = unit.clock;
        unit.clock = beginAttackWindup(unit.clock, time, unit.timing);
        if (before !== unit.clock) record('windup', unit, target);
        continue;
      }
      const swing = finishAttackWindup(unit.clock, time);
      if (!swing.ready) continue;
      unit.clock = swing.clock;
      unit.action = 'attack';
      unit.attackCount++;
      record('attack', unit, target);
      const crit = random() < Math.min(0.85, unit.critChance + (unit.id === 'maccready' ? 0.1 : 0));
      let amount = unit.atk * (unit.buffUntil > time ? unit.buffAtk : 1) * (crit ? unit.critMult : 1);
      if (unit.effects.tripleHit && unit.attackCount % unit.effects.tripleHit === 0) amount *= 2;
      if (labHexDistance(unit, target) >= 3) amount *= 1 + (unit.traits.longRangeDmg || 0);
      if (unit.invisibleUntil > time) amount *= 1 + (unit.effects.bonusDmgFromStealth || 0);
      damage(unit, target, amount, 'physical', true);
      if (unit.effects.poisonOnHit) dot(unit, target, unit.effects.poisonOnHit, 3, 'magic', true);
      if (unit.id === 'fahrenheit' && random() < 0.15) dot(unit, target, 50, 3);
      if (unit.id === 'robot-dog') byDistance(target, enemies(unit)).filter(foe => foe !== target).slice(0, 2).forEach(foe => damage(unit, foe, amount * 0.5, 'physical'));
      if (unit.id === 'sole-survivor' && alive(unit)) { unit.atk += 2; unit.maxHp += 20; unit.hp += 20; }
      if (unit.id === 'pickman' && crit) unit.ap = gainMana(unit.ap, unit.apMax, unit.apMax * 0.1, { kind: 'bonus', time, lockedUntil: unit.clock.manaLockedUntil });
      unit.ap = gainMana(unit.ap, unit.apMax, unit.apGain, { kind: 'attack', time, lockedUntil: unit.clock.manaLockedUntil });
    }
    if (tick % (benchmark ? 1 : Math.round(0.25 / STEP)) === 0 || !hasBothTeams()) snapshot();
  }
  if (capture && frames.at(-1)?.time !== time) snapshot();
  const survivors = {
    blue: units.filter(unit => unit.side === 'blue' && alive(unit) && !unit.summoned).length,
    red: units.filter(unit => unit.side === 'red' && alive(unit) && !unit.summoned).length,
  };
  const livingBlue = units.some(unit => unit.side === 'blue' && alive(unit));
  const livingRed = units.some(unit => unit.side === 'red' && alive(unit));
  const winner = livingBlue === livingRed ? 'draw' : livingBlue ? 'blue' : 'red';
  return {
    seed, rulesVersion: COMBAT_RULES_VERSION, winner, duration: time, timedOut: time >= maxTime && livingBlue && livingRed,
    survivors, warnings, frames, events,
    units: units.filter(unit => !unit.summoned).map(unit => ({
      uid: unit.uid, instanceId: unit.instanceId, id: unit.id, side: unit.side, stars: unit.stars, items: [...unit.items],
      physical: round(unit.physical), magic: round(unit.magic), true: round(unit.true),
      damage: round(unit.physical + unit.magic + unit.true), healing: round(unit.healing),
      tanking: round(unit.tanking), kills: unit.kills, casts: unit.casts, attacks: unit.attackCount, hp: round(unit.hp), maxHp: round(unit.maxHp),
    })),
  };
}

/** A stationary firing-range test of the SAME ability, item, mana and timing code. */
export function simulateUnitBenchmark(unit, options = {}) {
  if (!unit || !Object.hasOwn(UNIT_DATABASE, unit.unitId || unit.id)) throw new Error('Choose a Wasteland unit to benchmark.');
  const duration = Math.round(clamp(finite(options.duration, 30), 1, 120) * 20) / 20;
  const target = {
    hp: clamp(finite(options.target?.hp, 1800), 1, 1000000),
    def: clamp(finite(options.target?.def, 60), 0, 1000),
    energyResist: clamp(finite(options.target?.energyResist, 0), 0, 0.9),
    count: clamp(Math.trunc(finite(options.target?.count, 1)), 1, 8),
  };
  const subject = { ...unit, unitId: unit.unitId || unit.id, id: 'benchmark-unit', row: 0, col: 3 };
  const result = simulateBattle([subject], [], { seed: options.seed ?? 1, captureReplay: true, benchmark: { duration, target } });
  const stats = result.units.find(entry => entry.side === 'blue');
  let cumulative = 0;
  let eventIndex = 0;
  const damageTypes = new Set(['physical', 'magic', 'true']);
  const timeline = result.frames.map(frame => {
    let damage = 0;
    while (eventIndex < result.events.length && result.events[eventIndex].time <= frame.time + 1e-9) {
      const event = result.events[eventIndex++];
      if (damageTypes.has(event.type) && event.targetUid?.startsWith('red:')) damage += event.amount;
    }
    cumulative += damage;
    const current = frame.units.find(entry => entry.uid === stats.uid);
    return { ...current, time: frame.time, damage: round(damage), cumulativeDamage: round(cumulative), dps: frame.time ? round(cumulative / frame.time) : 0 };
  });
  return {
    seed: result.seed, rulesVersion: COMBAT_RULES_VERSION, duration: result.duration, target, unitId: subject.unitId,
    unit: { id: subject.unitId, stars: stats.stars, items: stats.items },
    metrics: { ...stats, dps: round(stats.damage / result.duration), firstAttack: result.events.find(event => event.type === 'attack' && event.sourceUid === stats.uid)?.time ?? null, firstCast: result.events.find(event => event.type === 'ability' && event.sourceUid === stats.uid)?.time ?? null },
    timeline, events: result.events,
    warnings: [...LAB_ENGINE_LIMITS, 'Stationary, inert targets replenish HP after each hit. Damage is measured without overkill clipping; there is no movement, retaliation, takedown credit, or campaign augment.'],
  };
}

/** Runs independent seeded trials and captures the median-duration majority outcome. */
export function runBattleBatch(blue, red, options = {}) {
  const iterations = clamp(Math.trunc(finite(options.iterations, 100)), 1, 1000);
  const seed = options.seed ?? 1;
  const wins = { blue: 0, red: 0, draw: 0 };
  const trials = [];
  const totals = new Map();
  let totalDuration = 0;
  const meanSurvivors = { blue: 0, red: 0 };
  for (let index = 0; index < iterations; index++) {
    const trialSeed = `${seed}:${index}`;
    const result = simulateBattle(blue, red, { ...options, seed: trialSeed, captureReplay: false });
    wins[result.winner]++;
    totalDuration += result.duration;
    meanSurvivors.blue += result.survivors.blue / iterations;
    meanSurvivors.red += result.survivors.red / iterations;
    trials.push({ seed: trialSeed, duration: result.duration, winner: result.winner });
    for (const unit of result.units) {
      if (!totals.has(unit.uid)) totals.set(unit.uid, { ...unit, physical: 0, magic: 0, true: 0, damage: 0, healing: 0, tanking: 0, kills: 0, casts: 0 });
      const total = totals.get(unit.uid);
      for (const key of ['physical', 'magic', 'true', 'damage', 'healing', 'tanking', 'kills', 'casts']) total[key] += unit[key] / iterations;
    }
  }
  const majority = Object.keys(wins).sort((a, b) => wins[b] - wins[a])[0];
  const candidates = trials.filter(trial => trial.winner === majority).sort((a, b) => a.duration - b.duration);
  const typical = candidates[Math.floor(candidates.length / 2)];
  const representative = simulateBattle(blue, red, { ...options, seed: typical.seed, captureReplay: true });
  return {
    seed, iterations, wins,
    winRate: { blue: wins.blue / iterations, red: wins.red / iterations, draw: wins.draw / iterations },
    meanDuration: round(totalDuration / iterations), meanSurvivors,
    units: [...totals.values()].map(unit => Object.fromEntries(Object.entries(unit).map(([key, value]) => [key, typeof value === 'number' ? round(value) : value]))),
    representative, warnings: representative.warnings,
  };
}
