// Shared Wasteland rules. Durations are our own tuning in seconds, not measured TFT timings.
export const COMBAT_RULES_VERSION = '2.0';
export const COMBAT_STEP_SECONDS = 0.05;
export const CAMPAIGN_STEP_SECONDS = 0.1;
export const CAMPAIGN_COMBAT_SECONDS = 60;
const safe = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
const bounded = (value, min, max) => Math.min(max, Math.max(min, safe(value)));

// Both armies index their formation from the rear, with slots 7–13 in front.
// Share this rule with the renderer so it can anticipate the next target.
export function campaignDistance(a, b, opposing = false) {
  const rowA = Math.floor(a / 7), rowB = Math.floor(b / 7);
  return Math.abs(a % 7 - b % 7) + (opposing ? 2 - rowA - rowB : Math.abs(rowA - rowB));
}

export function compareCampaignTargets(position, a, b) {
  return campaignDistance(position, a.position, true) - campaignDistance(position, b.position, true) || a.position - b.position;
}

export function getStarMultiplier(stars = 1) {
  return [1, 1.8, 2.5][Math.max(0, Math.min(2, Math.trunc(safe(stars, 1)) - 1))];
}

export function mitigateDamage(amount, { type = 'physical', defense = 0, armorPierce = 0, energyResist = 0, damageReduction = 0 } = {}) {
  let value = Math.max(0, safe(amount));
  if (type === 'true') return value;
  if (type === 'physical') value *= 100 / (100 + Math.max(0, safe(defense)) * (1 - bounded(armorPierce, 0, 1)));
  if (type === 'energy' || type === 'magic') value *= 1 - bounded(energyResist, 0, 0.9);
  return value * (1 - bounded(damageReduction, 0, 0.9));
}

/** DoT/reflection are deliberately not fresh hits; mana lock blocks all sources. */
export function gainMana(current, maximum, amount, { kind = 'attack', time = 0, lockedUntil = 0 } = {}) {
  const max = Math.max(0, safe(maximum));
  const initial = bounded(current, 0, max);
  if (!['attack', 'hit', 'regen', 'bonus'].includes(kind) || safe(time) < safe(lockedUntil)) return initial;
  return bounded(initial + Math.max(0, safe(amount)), 0, max);
}

export function getCombatTiming(unit = {}) {
  const melee = unit._effectiveRange === 'melee' || unit.range === 'melee' || unit.attackRange === 1 || unit.range === 1;
  const role = unit.role || unit.definition?.role;
  return {
    attackWindup: melee ? 0.2 : 0.3,
    castDuration: role === 'caster' ? 0.6 : role === 'medic' ? 0.5 : 0.4,
    recovery: 0.15,
    manaLockDuration: role === 'caster' ? 0.6 : role === 'medic' ? 0.5 : 0.4,
  };
}

export function createCombatClock(time = 0) {
  return { attackProgress: 1, windupUntil: null, castUntil: 0, manaLockedUntil: 0, recoveryUntil: 0, lastUpdate: time };
}

export function advanceCombatClock(clock, time, attackSpeed = 1, paused = false) {
  const now = Math.max(safe(time), clock.lastUpdate);
  const activeStart = Math.max(clock.lastUpdate, clock.castUntil, clock.recoveryUntil);
  const elapsed = Math.max(0, now - activeStart);
  return {
    ...clock, lastUpdate: now,
    attackProgress: paused ? clock.attackProgress : Math.min(1, clock.attackProgress + elapsed * Math.max(0.05, safe(attackSpeed, 1))),
  };
}

export function beginAttackWindup(clock, time, timing) {
  if (clock.windupUntil !== null || clock.attackProgress < 1 - 1e-9 || time + 1e-9 < clock.recoveryUntil || time + 1e-9 < clock.castUntil) return clock;
  return { ...clock, attackProgress: Math.max(0, clock.attackProgress - 1), windupUntil: time + timing.attackWindup };
}

export function finishAttackWindup(clock, time) {
  if (clock.windupUntil === null || time + 1e-9 < clock.windupUntil) return { ready: false, clock };
  return { ready: true, clock: { ...clock, windupUntil: null } };
}

export function beginCastTiming(clock, time, timing) {
  return {
    ...clock, attackProgress: 0, windupUntil: null, lastUpdate: time,
    castUntil: time + timing.castDuration,
    manaLockedUntil: time + timing.manaLockDuration,
    recoveryUntil: time + timing.castDuration + timing.recovery,
  };
}

export function finishCastTiming(clock, time) {
  // A cast starts a fresh attack after recovery rather than preserving a banked swing.
  return { ...clock, attackProgress: 1, windupUntil: null, lastUpdate: time };
}
