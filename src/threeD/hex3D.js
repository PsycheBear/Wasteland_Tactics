import { UNIT_DATABASE } from '../data/units.js';
import { getWeaponType, WEAPON_COLORS } from '../data/unitTypes.js';
import { SHELTER_MODEL_CATALOG } from './modelCatalog.js';

export const ARENA_ROWS = 8;
export const ARENA_COLUMNS = 7;
export const HEX_RADIUS = 0.88;
export const ARENA_FLOOR_Y = 0.16;

/** Pointy hexes, odd rows offset right. Both renderers use the engine's global rows. */
export function hexToWorld(row, col, radius = HEX_RADIUS) {
  return {
    // The presentation camera looks from +Z: world -X is screen-right.
    // Mirror the world axis so A..G follow the tactical board from left to right.
    x: -Math.sqrt(3) * radius * (col + (row & 1) * 0.5 - 3.25),
    y: ARENA_FLOOR_Y,
    z: 1.5 * radius * (row - 3.5),
  };
}

export function arenaCell(row, col) {
  if (!Number.isInteger(row) || !Number.isInteger(col) || row < 0 || row >= ARENA_ROWS || col < 0 || col >= ARENA_COLUMNS) return null;
  const side = row < 4 ? 'red' : 'blue';
  return { side, row: side === 'red' ? 3 - row : row - 4, col, globalRow: row };
}

export function worldToHex(x, z, radius = HEX_RADIUS) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
  let best = null;
  let distance = Infinity;
  for (let row = 0; row < ARENA_ROWS; row++) for (let col = 0; col < ARENA_COLUMNS; col++) {
    const center = hexToWorld(row, col, radius);
    const dx = Math.abs(x - center.x);
    const dz = Math.abs(z - center.z);
    const squared = dx * dx + dz * dz;
    if (dx <= Math.sqrt(3) * radius / 2 + 1e-7 && dz <= radius + 1e-7
      && dx + Math.sqrt(3) * dz <= Math.sqrt(3) * radius + 1e-7 && squared < distance) {
      best = arenaCell(row, col); distance = squared;
    }
  }
  return best;
}

export function isSelectedActor(unit, selection) {
  if (!selection || unit.side !== selection.side) return false;
  return [unit.uid, unit.instanceId, unit.uid?.replace(/^(blue|red):/, '')].filter(Boolean).includes(selection.id);
}

export function actorKey(unit) {
  return String(unit.uid || `${unit.side}:${unit.instanceId || unit.id}`);
}

export function canvasPickCoordinates(rect, renderWidth, renderHeight, hardwareScaling, clientX, clientY) {
  // Babylon applies inverse hardware scaling internally, so feed canvas pixels,
  // not already-scaled framebuffer pixels (otherwise high-DPI drops miss).
  return {
    x: (clientX - rect.left) / Math.max(1, rect.width) * renderWidth * hardwareScaling,
    y: (clientY - rect.top) / Math.max(1, rect.height) * renderHeight * hardwareScaling,
  };
}

export const ACTOR_POSE_SECONDS = Object.freeze({ attack: .45, ability: .55, hit: .22, dodge: .30, death: .80, victory: 2.4 });
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const finite = value => typeof value === 'number' && Number.isFinite(value);
const validMode = value => value === 'melee' || value === 'ranged';
const validWeapon = value => typeof value === 'string' && Object.hasOwn(WEAPON_COLORS, value);
const attackEvent = event => event?.type === 'attack' || event?.cause === 'attack' || ['lunge', 'projectile'].includes(event?.type);
const damageEvent = event => ['physical', 'magic', 'energy', 'true', 'impact'].includes(event?.type) || event?.cause === 'impact' || attackEvent(event);
const eventAge = (event, time) => event ? Math.max(0, time - event.time) : null;

/** Presentation follows effective range, never the shape of a carried prop. */
export function actorWeaponProfile(unit = {}) {
  const id = unit.modelId || unit.unitId || unit.id;
  const definition = UNIT_DATABASE[id] || UNIT_DATABASE[unit.id] || {};
  const model = SHELTER_MODEL_CATALOG[id] || SHELTER_MODEL_CATALOG[unit.id];
  let attackMode = validMode(unit.attackMode) ? unit.attackMode : validMode(unit._effectiveRange) ? unit._effectiveRange : null;
  const declared = unit.range ?? definition.range;
  const effectiveRange = finite(unit._effectiveAttackRange) ? unit._effectiveAttackRange : null;
  if (!attackMode && effectiveRange !== null) attackMode = effectiveRange <= 1 ? 'melee' : 'ranged';
  if (!attackMode && validMode(declared)) attackMode = declared;
  if (!attackMode && finite(unit.range)) attackMode = unit.range <= 1 ? 'melee' : 'ranged';
  if (!attackMode && declared === 'dual') {
    // Campaign's effective lock normally supplies this. Editable lab/practice
    // actors have stable starting rows; replay snapshots carry their own mode.
    const localRow = finite(unit.position) ? Math.floor(unit.position / 7) === 0 ? 3 : 0
      : finite(unit.row) ? unit.side === 'red' ? 3 - unit.row : unit.row - 4 : 3;
    attackMode = localRow >= 2 ? 'ranged' : 'melee';
  }
  const attackRange = effectiveRange ?? (finite(unit.attackRange) ? unit.attackRange : finite(unit.range) ? unit.range : definition.attackRange);
  attackMode ||= finite(attackRange) && attackRange <= 1 ? 'melee' : 'ranged';
  const weaponType = attackMode === 'melee' ? 'melee' : validWeapon(unit.weaponType) ? unit.weaponType : getWeaponType(id, attackMode);
  const role = unit.role || definition.role || null;
  const isBoss = !!(unit.isBoss || unit.bossMechanic || definition.isBoss);
  let weaponKind = unit.weaponKind || model?.weapon || 'pistol';
  if ((id === 'deathclaw' || unit.modelId === 'deathclaw') && attackMode === 'melee') weaponKind = 'claws';
  if ((id === 'dogmeat' || id === 'robot-dog' || unit.modelId === 'robot-dog') && attackMode === 'melee') weaponKind = 'bite';
  return {
    weaponType, weaponKind, attackMode, role, isBoss,
    attackRange: attackMode === 'melee' ? 1 : finite(attackRange) ? attackRange : 3,
  };
}

/**
 * Derive seekable pose timing from either lab replay events or campaign's
 * render-only physical/magic events. Unknown death time stays unknown so the
 * scene can retain its observed death start after the short event buffer ages.
 */
export function actorCombatPresentation(unit = {}, time = 0, events = []) {
  const now = finite(time) ? Math.max(0, time) : 0;
  const profile = actorWeaponProfile(unit);
  const uid = typeof unit.uid === 'string' && unit.uid.length ? unit.uid : null;
  let attack = null, outgoing = null, hit = null, death = null, revive = null, dodge = null;
  let attackIndex = -1, outgoingIndex = -1, hitIndex = -1, deathIndex = -1, reviveIndex = -1, dodgeIndex = -1;
  const newer = (prior, event) => !prior || event.time >= prior.time;
  for (const [index, event] of (Array.isArray(events) ? events : []).entries()) {
    if (!event || !finite(event.time) || event.time < 0 || event.time > now + 1e-7) continue;
    if (uid && event.sourceUid === uid) {
      if (attackEvent(event) && newer(attack, event)) { attack = event; attackIndex = index; }
      if ((attackEvent(event) || ['ability', 'revive'].includes(event.type)) && newer(outgoing, event)) { outgoing = event; outgoingIndex = index; }
    }
    if (uid && event.targetUid === uid) {
      if (damageEvent(event) && newer(hit, event)) { hit = event; hitIndex = index; }
      if (event.type === 'death' && newer(death, event)) { death = event; deathIndex = index; }
      if (event.type === 'revive' && newer(revive, event)) { revive = event; reviveIndex = index; }
      if (event.type === 'dodge' && newer(dodge, event)) { dodge = event; dodgeIndex = index; }
    }
  }
  const alive = unit.alive !== false && !(finite(unit.hp) && unit.hp <= 0) && !(finite(unit.currentHp) && unit.currentHp <= 0);
  const beforeRevive = (event, index) => event && revive && (event.time < revive.time || event.time === revive.time && index < reviveIndex);
  if (beforeRevive(death, deathIndex)) death = null;
  if (beforeRevive(attack, attackIndex)) attack = null;
  if (beforeRevive(outgoing, outgoingIndex)) outgoing = null;
  if (beforeRevive(hit, hitIndex)) hit = null;
  if (beforeRevive(dodge, dodgeIndex)) dodge = null;
  const providedAttack = finite(unit.attackStartedAt) && unit.attackStartedAt <= now && (!revive || unit.attackStartedAt > revive.time) ? unit.attackStartedAt : null;
  const attackStartedAt = attack?.time ?? providedAttack;
  const attackAge = attackStartedAt === null ? null : Math.max(0, now - attackStartedAt);
  const providedDeath = finite(unit.deathStartedAt) && unit.deathStartedAt <= now && (!revive || unit.deathStartedAt > revive.time) ? unit.deathStartedAt : null;
  const deathStartedAt = alive ? null : death?.time ?? providedDeath;
  const deathAge = deathStartedAt === null ? null : Math.max(0, now - deathStartedAt);
  const hitAge = hit && (!dodge || dodge.time < hit.time) && now - hit.time <= ACTOR_POSE_SECONDS.hit ? eventAge(hit, now) : null;
  const windupProgress = finite(unit.windupProgress) ? clamp(unit.windupProgress, 0, 1)
    : finite(unit.windupRemaining) && unit.windupRemaining > 0 ? clamp(1 - unit.windupRemaining / (profile.attackMode === 'melee' ? .2 : .3), 0, 1) : null;
  const winding = unit.action === 'windup' || unit.windupRemaining > 0;
  const attackProgress = winding && windupProgress !== null ? windupProgress : attackAge !== null ? clamp(attackAge / ACTOR_POSE_SECONDS.attack, 0, 1)
    : windupProgress ?? (finite(unit.attackProgress) ? clamp(unit.attackProgress, 0, 1) : 0);
  let action = 'idle';
  if (!alive) action = 'death';
  else if (unit.victory || unit.action === 'victory') action = 'victory';
  else if (unit.action === 'stunned') action = 'stunned';
  else if (unit.action === 'casting' || unit.castRemaining > 0) action = 'casting';
  else if (winding) action = 'windup';
  else if (outgoing && now - outgoing.time <= (attackEvent(outgoing) ? ACTOR_POSE_SECONDS.attack : ACTOR_POSE_SECONDS.ability)) action = attackEvent(outgoing) ? 'attack' : outgoing.type;
  else if (revive && now - revive.time <= ACTOR_POSE_SECONDS.ability) action = 'revive';
  else if (dodge && now - dodge.time <= ACTOR_POSE_SECONDS.dodge) action = 'dodge';
  else if (['move', 'attack', 'hit', 'dodge', 'revive', 'ability', 'victory'].includes(unit.action)) action = unit.action;
  else if (hitAge !== null) action = 'hit';
  const activeTarget = outgoing && now - outgoing.time <= .7 && outgoing.targetUid !== unit.uid ? outgoing.targetUid : null;
  const sniperWindow = profile.role === 'sniper' && attackEvent(outgoing) ? ACTOR_POSE_SECONDS.attack + .18 : null;
  if (alive && !unit.victory && outgoing && attackEvent(outgoing) && sniperWindow && now - outgoing.time <= sniperWindow && action === 'idle') action = 'attack';
  return {
    ...profile, action, targetUid: activeTarget || unit.targetUid,
    attackStartedAt, attackAge, attackProgress, windupProgress,
    deathStartedAt, deathAge, deathProgress: deathAge === null ? null : clamp(deathAge / ACTOR_POSE_SECONDS.death, 0, 1),
    dodgeAge: eventAge(dodge, now), hitAge, killerUid: !alive && death ? death.sourceUid || null : null,
    killerWeaponType: alive ? null : validWeapon(death?.killerWeaponType) ? death.killerWeaponType : validWeapon(death?.weaponType) ? death.weaponType : null,
  };
}

/** Compatibility wrapper for existing scene/gallery callers. */
export function actorAnimation(unit, time, events = []) {
  return actorCombatPresentation(unit, time, events).action;
}
