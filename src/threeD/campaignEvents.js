import { UNIT_DATABASE, isMeleeUnit } from '../data/units.js';
import { getWeaponType } from '../data/unitTypes.js';
import { WEAPON_COLORS, WEAPON_TYPES } from '../data/unitTypes.js';
import { SHELTER_MODEL_CATALOG } from './modelCatalog.js';

const uid = value => typeof value === 'string' && value.length > 0 && value.length <= 200 ? value : null;
const damageType = (unitId, attackMode) => getWeaponType(unitId, attackMode) === 'energy' ? 'magic' : 'physical';
const finiteTime = value => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const sameTime = (a, b) => Math.abs(a - b) < 0.00001;
const validWeapon = value => typeof value === 'string' && Object.hasOwn(WEAPON_COLORS, value);
const mode = value => value === 'melee' || value === 'ranged';

function visualMetadata(raw) {
  const definition = UNIT_DATABASE[raw.unitId];
  const declared = raw.range ?? definition?.range;
  let attackMode = mode(raw.attackMode) ? raw.attackMode : mode(raw._effectiveRange) ? raw._effectiveRange : undefined;
  const distance = raw._effectiveAttackRange ?? raw.attackRange ?? (typeof declared === 'number' ? declared : definition?.attackRange);
  if (!attackMode && Number.isFinite(raw._effectiveAttackRange)) attackMode = raw._effectiveAttackRange <= 1 ? 'melee' : 'ranged';
  if (!attackMode && mode(declared)) attackMode = declared;
  if (!attackMode && declared !== 'dual' && Number.isFinite(distance)) attackMode = distance <= 1 ? 'melee' : 'ranged';
  return {
    weaponType: attackMode === 'melee' ? 'melee' : validWeapon(raw.weaponType) ? raw.weaponType : Object.hasOwn(WEAPON_TYPES, raw.unitId) ? getWeaponType(raw.unitId, attackMode) : undefined,
    weaponKind: typeof raw.weaponKind === 'string' ? raw.weaponKind : SHELTER_MODEL_CATALOG[raw.unitId]?.weapon,
    attackMode, attackRange: attackMode === 'melee' ? 1 : Number.isFinite(distance) && distance > 0 ? distance : undefined,
    killerWeaponType: validWeapon(raw.killerWeaponType) ? raw.killerWeaponType : null,
  };
}

/** Convert a legacy campaign VFX callback to an event for rendering only. */
export function campaignVisualEvent(raw) {
  if (!raw || !finiteTime(raw.time)) return null;
  const sourceUid = uid(raw.fromUid || raw.attackerUid || raw.sourceUid);
  const targetUid = uid(raw.toUid || raw.targetUid);
  const base = {
    time: raw.time, sourceUid, targetUid, unitId: uid(raw.unitId),
    amount: Number.isFinite(raw.amount) && raw.amount > 0 ? raw.amount : 0,
    renderOnly: true, ...visualMetadata(raw),
  };
  if (raw.type === 'lunge' || raw.type === 'projectile') {
    if (!sourceUid || !targetUid) return null;
    return { ...base, type: damageType(raw.unitId, base.attackMode), cause: 'attack', projectile: base.attackMode ? base.attackMode !== 'melee' : raw.type === 'projectile' || !isMeleeUnit(raw.unitId), isCrit: !!raw.isCrit };
  }
  if (raw.type === 'impact') {
    if (!targetUid) return null;
    return { ...base, sourceUid: sourceUid || targetUid, type: damageType(raw.unitId, base.attackMode), cause: 'impact', projectile: false, isCrit: !!raw.isCrit };
  }
  if (raw.type === 'ability') {
    if (!sourceUid) return null;
    return { ...base, targetUid: targetUid || uid(raw.allyUids?.[0]) || sourceUid, type: 'ability', cause: 'ability', projectile: false, label: UNIT_DATABASE[raw.unitId]?.ability || 'Ability' };
  }
  if (raw.type === 'dodge' || raw.type === 'heal' || raw.type === 'death' || raw.type === 'revive') {
    if (!targetUid) return null;
    return { ...base, sourceUid: sourceUid || targetUid, type: raw.type, cause: raw.type, projectile: false };
  }
  return null;
}

/**
 * Each attack's lunge/projectile/impact callbacks describe the same visual.
 * Coalesce them, retain independent attackers, and keep a bounded recent buffer.
 * No combat unit, damage amount, outcome, or replay persistence is modified.
 */
export function appendCampaignVisualEvent(previous = [], raw, { limit = 64 } = {}) {
  const converted = campaignVisualEvent(raw);
  if (!converted) return Array.isArray(previous) ? previous : [];
  const cap = Number.isInteger(limit) ? Math.max(1, Math.min(512, limit)) : 64;
  const events = (Array.isArray(previous) ? previous : []).filter(event => finiteTime(event?.time)
    && event.time <= converted.time + 0.00001 && converted.time - event.time <= 2);
  let matching = -1;
  for (let index = events.length - 1; index >= 0; index--) {
    const event = events[index];
    if (!sameTime(event.time, converted.time) || event.targetUid !== converted.targetUid) continue;
    if (converted.cause === 'impact' && ['attack', 'impact'].includes(event.cause)
      && (converted.sourceUid === converted.targetUid || converted.sourceUid === event.sourceUid)
      && (!converted.unitId || event.unitId === converted.unitId)) { matching = index; break; }
    if (converted.cause === event.cause && converted.sourceUid === event.sourceUid && converted.type === event.type) { matching = index; break; }
  }
  if (matching >= 0) {
    const previousEvent = events[matching];
    events[matching] = { ...previousEvent, amount: converted.amount || previousEvent.amount,
      isCrit: !!(converted.isCrit || previousEvent.isCrit),
      weaponType: converted.weaponType ?? previousEvent.weaponType,
      weaponKind: converted.weaponKind ?? previousEvent.weaponKind,
      attackMode: converted.attackMode ?? previousEvent.attackMode,
      attackRange: converted.attackRange ?? previousEvent.attackRange,
      projectile: (converted.attackMode ?? previousEvent.attackMode) === 'melee' ? false : previousEvent.projectile || (converted.cause === 'attack' && converted.projectile) };
  } else {
    if (converted.type === 'death' && converted.sourceUid === converted.targetUid) {
      const attacker = [...events].reverse().find(event => event.targetUid === converted.targetUid && event.cause === 'attack');
      if (attacker) {
        converted.sourceUid = attacker.sourceUid;
        converted.killerWeaponType ||= attacker.weaponType || null;
      }
    }
    events.push(converted);
  }
  return events.slice(-cap);
}
