import { UNIT_DATABASE } from '../data/units.js';
import { getStarMultiplier } from '../systems/combatRules.js';
import { actorCombatPresentation, actorWeaponProfile } from './hex3D.js';

function actor(unit, side, row, col, extra = {}) {
  const id = unit.unitId || unit.id;
  const def = UNIT_DATABASE[id] || unit;
  const stars = unit.stars || 1;
  const maxHp = unit.maxHp || (def.hp || 500) * getStarMultiplier(stars);
  const uid = unit.uid || `${side}:${unit.id}`;
  const modelId = extra.modelId || unit.modelId || id;
  const profile = actorWeaponProfile({ ...def, ...unit, id, row, side, modelId, role: unit.role || def.role, isBoss: unit.isBoss || !!unit.bossMechanic });
  return {
    uid, instanceId: unit.unitId ? unit.id : unit.uid || unit.id, id, side, stars, row, col,
    name: unit.name || def.name || id, rawUnitId: unit.id, modelId,
    hp: unit.currentHp ?? unit.hp ?? maxHp, maxHp, ap: unit.mana ?? unit.ap ?? 0,
    apMax: unit.manaMax ?? unit.apMax ?? def.apMax ?? 100,
    alive: (unit.currentHp ?? unit.hp ?? maxHp) > 0,
    attackSpeed: unit.attackSpeed ?? def.attackSpeed ?? 1,
    role: profile.role || unit.role || def.role || null,
    isBoss: !!(profile.isBoss || unit.isBoss || unit.bossMechanic),
    action: 'ready', items: unit.items || [], ...profile, ...extra,
  };
}

export function labSceneUnits(config) {
  return ['blue', 'red'].flatMap(side => (config[side] || []).map(unit => actor(unit, side, side === 'red' ? 3 - unit.row : 4 + unit.row, unit.col)));
}

export function practiceSceneUnits(state) {
  return state.board.flatMap((unit, index) => unit ? [actor(unit, 'blue', 4 + Math.floor(index / 7), index % 7, { zone: 'board', localIndex: index })] : []);
}

export function campaignModelId(unit) {
  if (UNIT_DATABASE[unit.id]) return unit.id;
  const label = `${unit.creepArt || ''} ${unit.name || ''} ${unit.id || ''}`.toLowerCase();
  if (/deathclaw|radscorpion/.test(label)) return 'deathclaw';
  if (/mutant|swan/.test(label)) return 'strong';
  if (/sentry|robot/.test(label)) return 'robot-dog';
  if (/glowing|ghoul|atom/.test(label)) return 'hancock';
  if (/courser|synth/.test(label)) return 'x6-88';
  if (/lorenzo/.test(label)) return 'jack-cabot';
  if (/triggerman/.test(label)) return 'nick';
  if (/talon|gunner/.test(label)) return 'kellogg';
  if (/sniper|marksman/.test(label)) return 'maccready';
  if (/caster|psyker|mage/.test(label)) return 'dima';
  return 'cait';
}

/** Presentation-only silhouette bias for remapped bosses and creeps. */
export function campaignPresentationScale(unit, modelId = campaignModelId(unit)) {
  if (unit.isBoss || unit.bossMechanic) return modelId === 'deathclaw' || modelId === 'strong' ? 1.22 : 1.12;
  if (!UNIT_DATABASE[unit.id]) return modelId === 'deathclaw' ? 1.08 : .92;
  return 1;
}

export function campaignSceneUnits({ board = [], bench = [], combatUnits = [], combatEnemies = [], phase, animations = {}, time = 0, events = [] }) {
  const players = phase === 'combat' ? combatUnits : board.map((unit, position) => unit && ({ ...unit, position })).filter(Boolean);
  const enemies = phase === 'combat' ? combatEnemies.filter(Boolean) : [];
  const battlefield = [['blue', players], ['red', enemies]].flatMap(([side, units]) => units.map((unit, index) => {
    const position = Number.isInteger(unit.position) ? unit.position : index;
    const localRow = position < 7 ? 3 : 0;
    const clock = unit._combatClock;
    const action = (unit.currentHp ?? unit.hp ?? 1) <= 0 ? 'death'
      : unit._pendingCast ? 'casting'
        : unit.stunDuration > 0 ? 'stunned'
          : clock?.windupUntil != null && time <= clock.windupUntil ? 'windup'
      : animations.ability?.includes(unit.uid) ? 'ability'
        : animations.attacking?.includes(unit.uid) ? 'attack'
          : animations.hit?.includes(unit.uid) ? 'hit' : 'ready';
    const modelId = campaignModelId(unit);
    const recent = events.findLast(event => event.sourceUid === unit.uid && event.targetUid !== unit.uid
      && !['death', 'heal'].includes(event.type) && event.cause !== 'impact'
      && Number.isFinite(event.time) && time - event.time >= 0 && time - event.time < 0.7);
    const windupRemaining = Number.isFinite(clock?.windupUntil) ? Math.max(0, clock.windupUntil - time) : 0;
    const windupDuration = unit._combatTiming?.attackWindup || (unit._effectiveRange === 'melee' || unit.range === 'melee' ? .2 : .3);
    const result = actor(unit, side, side === 'red' ? 3 - localRow : 4 + localRow, position % 7, {
      modelId, localIndex: position, zone: side === 'blue' ? 'board' : 'enemy', action,
      presentationScale: campaignPresentationScale(unit, modelId),
      isBoss: !!(unit.isBoss || unit.bossMechanic),
      attackProgress: clock?.attackProgress, attackCharge: clock?.attackProgress, hasAttackClock: !!clock,
      windupRemaining, windupProgress: windupRemaining > 0 ? Math.max(0, Math.min(1, 1 - windupRemaining / windupDuration)) : null,
      castRemaining: Math.max(0, (unit._pendingCast?.resolveAt ?? time) - time), targetUid: recent?.targetUid || unit.targetUid,
    });
    if (phase !== 'combat') { result.hp = result.maxHp; result.alive = true; }
    else Object.assign(result, actorCombatPresentation(result, time, events));
    return result;
  }));
  // Reserves stay visible as living, idle companions throughout the round.
  // Their slot coordinates are a distinct world zone, never deployment hexes.
  const reserves = bench.flatMap((unit, index) => {
    if (!unit) return [];
    const result = actor(unit, 'blue', -1, index, {
      modelId: campaignModelId(unit), zone: 'bench', localIndex: index,
      benchIndex: index, worldBench: true, showHud: false, action: 'idle',
    });
    result.hp = result.maxHp;
    result.ap = 0;
    result.alive = true;
    return [result];
  });
  return [...battlefield, ...reserves];
}
